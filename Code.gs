const SPREADSHEET_ID = SpreadsheetApp.getActiveSpreadsheet().getId();

function doGet(e) {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Hệ thống Phòng họp không giấy - e-Cabinet')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// ==========================================
// 1. TIỆN ÍCH TRUY XUẤT DỮ LIỆU
// ==========================================
function getSheetData(sheetName) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  return data.slice(1).map((row, idx) => {
    let obj = { _rowIndex: idx + 2 };
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
}

function generateId(prefix) {
  return prefix + '_' + new Date().getTime().toString(36).toUpperCase();
}

// ==========================================
// 2. ĐĂNG NHẬP & PHÂN QUYỀN
// ==========================================
function loginUser(username, password) {
  const users = getSheetData('Users');
  const user = users.find(u => 
    String(u.Username).trim() === String(username).trim() && 
    String(u.Password).trim() === String(password).trim()
  );
  
  if (!user) {
    return { success: false, message: 'Sai tên đăng nhập hoặc mật khẩu!' };
  }
  if (user.Status !== 'ACTIVE') {
    return { success: false, message: 'Tài khoản đã bị khóa!' };
  }
  
  delete user.Password;
  return { success: true, user: user };
}

// ==========================================
// 3. QUẢN LÝ CUỘC HỌP & TÀI LIỆU
// ==========================================
function getDashboardData(userId) {
  const meetings = getSheetData('Meetings').reverse();
  const docs = getSheetData('Documents');
  const opinions = getSheetData('Opinions');
  const polls = getSheetData('Polls');
  const votes = getSheetData('Votes');

  return {
    meetings: meetings,
    documents: docs,
    opinions: opinions,
    polls: polls,
    votes: votes
  };
}

function createMeeting(payload, userRole) {
  if (!['ADMIN', 'CHU_TRI', 'THU_KY'].includes(userRole)) {
    return { success: false, message: 'Bạn không có quyền tạo cuộc họp!' };
  }
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Meetings');
  const id = generateId('MTG');
  sheet.appendRow([
    id,
    payload.title,
    payload.startTime,
    payload.location,
    payload.hostId,
    'ONGOING',
    ''
  ]);
  return { success: true, meetingId: id };
}

function addDocument(payload, userRole) {
  if (!['ADMIN', 'CHU_TRI', 'THU_KY'].includes(userRole)) {
    return { success: false, message: 'Không có quyền thêm tài liệu!' };
  }
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Documents');
  sheet.appendRow([
    generateId('DOC'),
    payload.meetingId,
    payload.title,
    payload.fileUrl,
    payload.docType || 'Tài liệu họp',
    new Date().toLocaleString('vi-VN')
  ]);
  return { success: true };
}

// ==========================================
// 4. GỬI Ý KIẾN & TỔNG HỢP Ý KIẾN
// ==========================================
function submitOpinion(payload) {
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Opinions');
  sheet.appendRow([
    generateId('OPN'),
    payload.meetingId,
    payload.userId,
    payload.fullName,
    payload.content,
    new Date().toLocaleString('vi-VN'),
    'NEW'
  ]);
  return { success: true };
}

function synthesizeOpinions(meetingId, summaryText, userRole) {
  if (!['ADMIN', 'CHU_TRI', 'THU_KY'].includes(userRole)) {
    return { success: false, message: 'Chỉ Chủ trì hoặc Thư ký mới được tổng hợp ý kiến!' };
  }
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  
  const mtgSheet = ss.getSheetByName('Meetings');
  const meetings = getSheetData('Meetings');
  const targetMtg = meetings.find(m => m.MeetingID === meetingId);
  if (targetMtg) {
    mtgSheet.getRange(targetMtg._rowIndex, 7).setValue(summaryText);
  }

  const opnSheet = ss.getSheetByName('Opinions');
  const opinions = getSheetData('Opinions');
  opinions.forEach(op => {
    if (op.MeetingID === meetingId && op.Status === 'NEW') {
      opnSheet.getRange(op._rowIndex, 7).setValue('SYNTHESIZED');
    }
  });

  return { success: true };
}

// ==========================================
// 5. BIỂU QUYẾT ĐIỆN TỬ (DÙNG LOCK SERVICE)
// ==========================================
function createPoll(payload, userRole) {
  if (!['ADMIN', 'CHU_TRI', 'THU_KY'].includes(userRole)) {
    return { success: false, message: 'Không có quyền tạo biểu quyết!' };
  }
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Polls');
  sheet.appendRow([
    generateId('POLL'),
    payload.meetingId,
    payload.question,
    JSON.stringify(payload.options),
    'OPEN',
    new Date().toLocaleString('vi-VN')
  ]);
  return { success: true };
}

function submitVote(pollId, userId, selectedOption) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const votes = getSheetData('Votes');
    const alreadyVoted = votes.find(v => v.PollID === pollId && v.UserID === userId);
    
    if (alreadyVoted) {
      return { success: false, message: 'Bạn đã thực hiện biểu quyết nội dung này rồi!' };
    }

    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Votes');
    sheet.appendRow([
      generateId('VOTE'),
      pollId,
      userId,
      selectedOption,
      new Date().toLocaleString('vi-VN')
    ]);
    return { success: true };
  } catch (e) {
    return { success: false, message: 'Hệ thống đang bận, vui lòng thử lại: ' + e.message };
  } finally {
    lock.releaseLock();
  }
}

function togglePollStatus(pollId, newStatus, userRole) {
  if (!['ADMIN', 'CHU_TRI', 'THU_KY'].includes(userRole)) {
    return { success: false, message: 'Không có quyền đóng/mở biểu quyết!' };
  }
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Polls');
  const polls = getSheetData('Polls');
  const target = polls.find(p => p.PollID === pollId);
  if (target) {
    sheet.getRange(target._rowIndex, 5).setValue(newStatus);
    return { success: true };
  }
  return { success: false, message: 'Không tìm thấy phiên biểu quyết' };
}

// ==========================================
// 6. HÀM KHỞI TẠO CẤU TRÚC GOOGLE SHEET TỰ ĐỘNG
// ==========================================
function setupDatabase() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const schema = {
    'Users': ['UserID', 'Username', 'Password', 'FullName', 'Role', 'Department', 'Status'],
    'Meetings': ['MeetingID', 'Title', 'StartTime', 'Location', 'HostID', 'Status', 'Summary'],
    'Documents': ['DocID', 'MeetingID', 'Title', 'FileUrl', 'DocType', 'UploadedAt'],
    'Opinions': ['OpinionID', 'MeetingID', 'UserID', 'FullName', 'Content', 'CreatedAt', 'Status'],
    'Polls': ['PollID', 'MeetingID', 'Question', 'OptionsJSON', 'Status', 'CreatedAt'],
    'Votes': ['VoteID', 'PollID', 'UserID', 'SelectedOption', 'VotedAt']
  };

  Object.keys(schema).forEach(name => {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(schema[name]);
      sheet.getRange(1, 1, 1, schema[name].length).setFontWeight('bold').setBackground('#e9ecef');
    }
  });

  const userSheet = ss.getSheetByName('Users');
  if (userSheet.getLastRow() === 1) {
    userSheet.appendRow(['U01', 'admin', '123456', 'Nguyễn Văn An', 'ADMIN', 'Văn phòng', 'ACTIVE']);
    userSheet.appendRow(['U02', 'thuky', '123456', 'Lê Minh Châu', 'THU_KY', 'Văn phòng', 'ACTIVE']);
    userSheet.appendRow(['U03', 'daibieu1', '123456', 'Trần Thị Bình', 'DAI_BIEU', 'Phòng Kế hoạch', 'ACTIVE']);
  }
}
