const CFG = window.ECABINET_CONFIG || {};
const APPS_SCRIPT_URL = CFG.APPS_SCRIPT_URL || '';
const POLL_INTERVAL_MS = CFG.POLL_INTERVAL_MS || 15000;

let currentUser = null;
let appData = { meetings: [], documents: [], opinions: [], polls: [], votes: [] };
let selectedMeetingId = null;
const ADMIN_ROLES = ['ADMIN', 'CHU_TRI', 'THU_KY'];

window.addEventListener('DOMContentLoaded', () => {
  if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL.includes('YOUR_DEPLOYMENT_ID')) {
    document.getElementById('apiWarning').classList.remove('d-none');
  }
});

async function callApi(action, payload = {}) {
  const res = await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, payload })
  });
  return await res.json();
}

async function handleLogin() {
  const u = document.getElementById('username').value;
  const p = document.getElementById('password').value;
  const btn = document.getElementById('btnLogin');
  document.getElementById('loginError').innerText = '';
  btn.disabled = true;
  btn.innerText = 'Đang xác thực...';

  try {
    const res = await callApi('login', { username: u, password: p });
    if (!res.success) {
      document.getElementById('loginError').innerText = res.message;
      return;
    }
    currentUser = res.user;
    initApp();
  } catch (err) {
    document.getElementById('loginError').innerText = 'Không kết nối được tới Apps Script: ' + err.message;
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="bi bi-box-arrow-in-right"></i> Đăng nhập';
  }
}

function initApp() {
  document.getElementById('loginScreen').classList.add('d-none');
  document.getElementById('appScreen').classList.remove('d-none');
  document.getElementById('lblFullName').innerText = currentUser.FullName;
  document.getElementById('lblRole').innerText = currentUser.Role;

  if (ADMIN_ROLES.includes(currentUser.Role)) {
    document.getElementById('btnNewMeeting').classList.remove('d-none');
    document.getElementById('btnAddDoc').classList.remove('d-none');
    document.getElementById('btnAddPoll').classList.remove('d-none');
    document.getElementById('adminSummaryControls').classList.remove('d-none');
  } else {
    document.getElementById('txtSummary').readOnly = true;
  }

  refreshData();
  setInterval(refreshData, POLL_INTERVAL_MS);
}

function logout() {
  location.reload();
}

async function refreshData() {
  if (!currentUser) return;
  const data = await callApi('getDashboard', { userId: currentUser.UserID });
  if (!data.success) return;
  appData = data;
  renderMeetings();
  if (selectedMeetingId) selectMeeting(selectedMeetingId);
}

function renderMeetings() {
  const container = document.getElementById('meetingList');
  container.innerHTML = appData.meetings.map(m => `
    <div class="card mb-2 meeting-card ${m.MeetingID === selectedMeetingId ? 'active' : ''}"
         onclick="selectMeeting('${m.MeetingID}')">
      <div class="card-body p-2">
        <div class="fw-bold small">${m.Title}</div>
        <div class="text-muted" style="font-size: 0.75rem;">
          <i class="bi bi-clock"></i> ${m.StartTime}
        </div>
      </div>
    </div>
  `).join('');
}

function selectMeeting(meetingId) {
  selectedMeetingId = meetingId;
  renderMeetings();
  const mtg = appData.meetings.find(m => m.MeetingID === meetingId);
  if (!mtg) return;

  document.getElementById('emptyState').classList.add('d-none');
  document.getElementById('meetingDetail').classList.remove('d-none');
  document.getElementById('detTitle').innerText = mtg.Title;
  document.getElementById('detTime').innerText = mtg.StartTime;
  document.getElementById('detLocation').innerText = mtg.Location;
  document.getElementById('detStatus').innerText = mtg.Status;

  if (document.activeElement.id !== 'txtSummary') {
    document.getElementById('txtSummary').value = mtg.Summary || '';
  }

  renderDocs(meetingId);
  renderOpinions(meetingId);
  renderPolls(meetingId);
}

function renderDocs(meetingId) {
  const docs = appData.documents.filter(d => d.MeetingID === meetingId);
  document.getElementById('cntDocs').innerText = docs.length;
  document.getElementById('docList').innerHTML = docs.length ? docs.map(d => `
    <a href="${d.FileUrl}" target="_blank" rel="noopener" class="list-group-item list-group-item-action d-flex justify-content-between align-items-center">
      <div>
        <i class="bi bi-file-earmark-text text-danger me-2"></i>
        <strong>${d.Title}</strong>
        <span class="badge bg-secondary ms-2">${d.DocType}</span>
      </div>
      <span class="btn btn-sm btn-outline-primary">Mở tài liệu <i class="bi bi-box-arrow-up-right"></i></span>
    </a>
  `).join('') : '<p class="text-muted small">Chưa có tài liệu cho phiên họp này.</p>';
}

async function saveDoc() {
  await callApi('addDocument', {
    meetingId: selectedMeetingId,
    title: document.getElementById('dTitle').value,
    fileUrl: document.getElementById('dUrl').value,
    docType: document.getElementById('dType').value,
    userRole: currentUser.Role
  });
  bootstrap.Modal.getInstance(document.getElementById('modalDoc')).hide();
  refreshData();
}

function renderOpinions(meetingId) {
  const list = appData.opinions.filter(o => o.MeetingID === meetingId).reverse();
  document.getElementById('cntOpinions').innerText = list.length;
  document.getElementById('opinionList').innerHTML = list.map(o => `
    <div class="opinion-item">
      <div class="d-flex justify-content-between">
        <strong class="text-primary small">${o.FullName}</strong>
        <span class="badge ${o.Status === 'SYNTHESIZED' ? 'bg-success' : 'bg-secondary'}">
          ${o.Status === 'SYNTHESIZED' ? 'Đã tổng hợp' : 'Mới'}
        </span>
      </div>
      <div class="mt-1">${o.Content}</div>
      <div class="text-muted text-end" style="font-size: 0.7rem;">${o.CreatedAt}</div>
    </div>
  `).join('');
}

async function sendOpinion() {
  const content = document.getElementById('txtOpinion').value.trim();
  if (!content) return;
  await callApi('submitOpinion', {
    meetingId: selectedMeetingId,
    userId: currentUser.UserID,
    fullName: currentUser.FullName,
    content
  });
  document.getElementById('txtOpinion').value = '';
  refreshData();
}

function autoDraftSummary() {
  const newOpinions = appData.opinions.filter(o => o.MeetingID === selectedMeetingId && o.Status === 'NEW');
  if (!newOpinions.length) return alert('Không có ý kiến mới nào cần gom!');
  const draft = newOpinions.map(o => `- Đ/c ${o.FullName}: ${o.Content}`).join('\n');
  const box = document.getElementById('txtSummary');
  box.value = (box.value ? box.value + '\n' : '') + draft;
}

async function saveSummary() {
  const res = await callApi('synthesizeOpinions', {
    meetingId: selectedMeetingId,
    summaryText: document.getElementById('txtSummary').value,
    userRole: currentUser.Role
  });
  if (res.success) {
    alert('Đã lưu và công bố tổng hợp ý kiến!');
    refreshData();
  }
}

function renderPolls(meetingId) {
  const polls = appData.polls.filter(p => p.MeetingID === meetingId).reverse();
  document.getElementById('cntPolls').innerText = polls.length;

  document.getElementById('pollList').innerHTML = polls.map(p => {
    const options = JSON.parse(p.OptionsJSON);
    const pollVotes = appData.votes.filter(v => v.PollID === p.PollID);
    const totalVotes = pollVotes.length;
    const myVote = pollVotes.find(v => v.UserID === currentUser.UserID);

    const optionsHtml = options.map(opt => {
      const count = pollVotes.filter(v => v.SelectedOption === opt).length;
      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
      const isMyChoice = myVote && myVote.SelectedOption === opt;
      return `
        <div class="mb-2">
          <div class="d-flex justify-content-between align-items-center mb-1">
            <div>
              ${p.Status === 'OPEN' && !myVote ?
                `<button onclick="castVote('${p.PollID}', '${opt}')" class="btn btn-sm btn-outline-primary me-2">Chọn</button>` : ''}
              <span class="${isMyChoice ? 'fw-bold text-success' : ''}">
                ${opt} ${isMyChoice ? '<i class="bi bi-check-circle-fill"></i> (Bạn đã chọn)' : ''}
              </span>
            </div>
            <span class="small fw-bold">${count} phiếu (${pct}%)</span>
          </div>
          <div class="progress" style="height: 8px;">
            <div class="progress-bar ${isMyChoice ? 'bg-success' : ''}" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');

    const adminBtn = ADMIN_ROLES.includes(currentUser.Role) ? `
      <button onclick="togglePoll('${p.PollID}', '${p.Status === 'OPEN' ? 'CLOSED' : 'OPEN'}')"
              class="btn btn-sm ${p.Status === 'OPEN' ? 'btn-outline-danger' : 'btn-outline-success'}">
        ${p.Status === 'OPEN' ? 'Kết thúc biểu quyết' : 'Mở lại biểu quyết'}
      </button>
    ` : '';

    return `
      <div class="poll-box shadow-sm">
        <div class="d-flex justify-content-between align-items-start mb-2">
          <h6 class="fw-bold mb-0">${p.Question}</h6>
          <div>
            <span class="badge ${p.Status === 'OPEN' ? 'bg-success' : 'bg-secondary'} me-1">
              ${p.Status === 'OPEN' ? 'Đang mở' : 'Đã chốt'}
            </span>
            ${adminBtn}
          </div>
        </div>
        <div class="text-muted small mb-3">Tổng số phiếu đã ghi nhận: <strong>${totalVotes}</strong></div>
        ${optionsHtml}
      </div>
    `;
  }).join('');
}

async function savePoll() {
  const q = document.getElementById('pQuestion').value.trim();
  const opts = document.getElementById('pOptions').value.split(',').map(s => s.trim()).filter(Boolean);
  if (!q || opts.length < 2) return alert('Vui lòng nhập câu hỏi và ít nhất 2 phương án!');
  await callApi('createPoll', { meetingId: selectedMeetingId, question: q, options: opts, userRole: currentUser.Role });
  bootstrap.Modal.getInstance(document.getElementById('modalPoll')).hide();
  refreshData();
}

async function castVote(pollId, option) {
  if (!confirm(`Xác nhận biểu quyết phương án: "${option}"? (Không thể thay đổi sau khi gửi)`)) return;
  const res = await callApi('submitVote', { pollId, userId: currentUser.UserID, selectedOption: option });
  if (!res.success) alert(res.message);
  refreshData();
}

async function togglePoll(pollId, newStatus) {
  await callApi('togglePollStatus', { pollId, newStatus, userRole: currentUser.Role });
  refreshData();
}

async function saveMeeting() {
  await callApi('createMeeting', {
    title: document.getElementById('mTitle').value,
    startTime: document.getElementById('mTime').value,
    location: document.getElementById('mLocation').value,
    hostId: currentUser.UserID,
    userRole: currentUser.Role
  });
  bootstrap.Modal.getInstance(document.getElementById('modalMeeting')).hide();
  refreshData();
}
