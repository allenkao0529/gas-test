// ==========================================
// ⚠️ 請替換為你部署 GAS 得到的 Web App URL
// ==========================================
const GAS_API_URL = "https://script.google.com/a/*/macros/s/AKfycbwOgsBQJNuVwYdupntaTke6AxC57XYlWaKvxfed8nOZZkV3Cko8wupWobDZ0s1TU8URWA/exec";

// --- 共用 API 呼叫模組 (取代 google.script.run) ---
async function apiCall(action, payload = null) {
  try {
    const response = await fetch(GAS_API_URL, {
      method: "POST",
      redirect: "follow", // 必填，讓 GAS 可以順利轉址
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // 必填，避開 CORS 預檢請求
      body: JSON.stringify({ action: action, payload: payload })
    });
    
    const result = await response.json();
    if (result.status === "success") {
      return result.data;
    } else {
      throw new Error(result.message);
    }
  } catch (error) {
    throw error;
  }
}

// ==========================================
// 以下是原本的 UI 控制與業務邏輯
// ==========================================
let editModal, authModalInstance, customAlertModalInstance, customConfirmModalInstance;
let isSystemUnlocked = false; 
let confirmCallback = null;

function toggleBtnLoading(btn, isLoading) {
  if (isLoading) {
    btn.dataset.originalText = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span>';
    btn.disabled = true;
  } else {
    btn.innerHTML = btn.dataset.originalText;
    btn.disabled = false;
  }
}

function customAlert(msg) {
  document.getElementById('customAlertMessage').innerText = msg;
  customAlertModalInstance.show();
}

function customConfirm(msg, callback) {
  document.getElementById('customConfirmMessage').innerText = msg;
  confirmCallback = callback;
  customConfirmModalInstance.show();
}

window.onload = function() { 
  initReportMonth(); 
  
  editModal = new bootstrap.Modal(document.getElementById('editClassModal'));
  authModalInstance = new bootstrap.Modal(document.getElementById('authModal'));
  customAlertModalInstance = new bootstrap.Modal(document.getElementById('customAlertModal'));
  customConfirmModalInstance = new bootstrap.Modal(document.getElementById('customConfirmModal'));
  
  document.getElementById('customConfirmBtn').addEventListener('click', function() {
    customConfirmModalInstance.hide();
    if (confirmCallback) confirmCallback();
  });

  document.getElementById('authPassword').addEventListener('keypress', function (e) {
      if (e.key === 'Enter') {
          e.preventDefault();
          submitAuth(document.getElementById('btnSubmitAuth'));
      }
  });

  showAuthModal(); 
};

function initReportMonth() {
  const now = new Date();
  document.getElementById('reportMonth').value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function showAuthModal() {
  if (!isSystemUnlocked) {
    authModalInstance.show();
    setTimeout(() => document.getElementById('authPassword').focus(), 500);
  }
}

// 🔐 登入解鎖 (使用 Async/Await 重寫)
async function submitAuth(btn) {
  const pwd = document.getElementById('authPassword').value;
  if(!pwd) return;
  
  toggleBtnLoading(btn, true);
  try {
    const isValid = await apiCall("verifySystemPassword", pwd);
    if (isValid) {
      isSystemUnlocked = true;
      authModalInstance.hide();
      document.querySelectorAll('.auth-lock').forEach(el => el.classList.add('d-none'));
      document.querySelectorAll('.auth-content').forEach(el => el.classList.remove('d-none'));
      
      // 解鎖成功後，一次抓取選單資料與排課列表
      initDropdowns();
      loadPendingClasses(); 
    } else {
      customAlert("❌ 密碼錯誤，請重新確認！");
      document.getElementById('authPassword').value = '';
    }
  } catch(err) {
    customAlert("連線錯誤：" + err.message);
  } finally {
    toggleBtnLoading(btn, false);
  }
}

// 初始化下拉選單
async function initDropdowns() {
  try {
    const data = await apiCall("getInitData");
    document.querySelectorAll('.global-student-select').forEach(sel => {
      sel.innerHTML = '<option value="">選擇學生...</option>';
      data.students.forEach(name => sel.add(new Option(name, name)));
    });
    document.querySelectorAll('.global-venue-select').forEach(sel => {
      sel.innerHTML = '';
      data.venues.forEach(venue => sel.add(new Option(venue, venue)));
    });
  } catch(err) {
    console.error("選單載入失敗", err);
  }
}

// 建立學生
async function submitStudent(btn) {
  const form = document.getElementById('studentForm');
  if(!form.name.value) return customAlert("請輸入姓名");
  toggleBtnLoading(btn, true);
  try {
    const msg = await apiCall("addStudent", { name: form.name.value, social: form.social.value });
    customAlert(msg); form.reset(); initDropdowns();
  } catch(err) { customAlert("錯誤：" + err.message); }
  toggleBtnLoading(btn, false);
}

// 建立方案
function submitPackage(btn) {
  const form = document.getElementById('packageForm');
  if(!form.studentName.value || !form.date.value || !form.sessions.value || !form.price.value) return customAlert("請填寫完整資訊");
  
  customConfirm(`請確認訂單內容：\n學生：${form.studentName.value}\n堂數：${form.sessions.value}\n金額：$${form.price.value}\n確認建立？`, async () => {
    toggleBtnLoading(btn, true);
    try {
      const msg = await apiCall("addPackage", { studentName: form.studentName.value, date: form.date.value, sessions: form.sessions.value, price: form.price.value });
      customAlert(msg); form.reset();
    } catch(err) { customAlert("錯誤：" + err.message); }
    toggleBtnLoading(btn, false);
  });
}

// 新增場館
async function submitVenue(btn) {
  const form = document.getElementById('venueForm');
  if(!form.venueName.value) return customAlert("請輸入場館名稱");
  toggleBtnLoading(btn, true);
  try {
    const msg = await apiCall("addVenue", form.venueName.value);
    customAlert(msg); form.reset(); initDropdowns();
  } catch(err) { customAlert("錯誤：" + err.message); }
  toggleBtnLoading(btn, false);
}

// 排課
async function submitClass(btn) {
  const form = document.getElementById('classForm');
  if(!form.studentName.value || !form.date.value || !form.time.value) return customAlert("請填寫完整資訊");
  
  toggleBtnLoading(btn, true);
  try {
    const res = await apiCall("addClassRecord", { studentName: form.studentName.value, date: form.date.value, time: form.time.value, venue: form.venue.value, venueFee: form.venueFee.value || 0 });
    customAlert(res.message);
    if(res.success) { form.reset(); loadPendingClasses(); }
  } catch(err) { customAlert("錯誤：" + err.message); }
  toggleBtnLoading(btn, false);
}

// 載入列表
async function loadPendingClasses() {
  if (!isSystemUnlocked) return;
  const container = document.getElementById('pendingClassesTable');
  container.innerHTML = '<div class="text-center py-3"><span class="spinner-border spinner-border-sm"></span> 載入中...</div>';
  
  try {
    const classes = await apiCall("getPendingClasses");
    if(classes.length === 0) {
      container.innerHTML = '<div class="text-center text-muted py-3">目前沒有待完成的課程</div>';
      return;
    }
    container.innerHTML = classes.map(c => `
      <div class="upcoming-item">
        <div class="d-flex justify-content-between mb-2">
          <div class="fw-bold fs-5 text-dark">${c.student}</div><span class="badge bg-light text-dark border">📍 ${c.venue}</span>
        </div>
        <div class="text-muted small mb-3">📅 ${c.date} ⏰ ${c.time}</div>
        <div class="d-flex gap-2">
          <button class="btn btn-sm btn-success flex-fill fw-bold" onclick="markComplete('${c.id}', this)">完成</button>
          <button class="btn btn-sm btn-outline-primary flex-fill fw-bold" onclick="openEditModal('${c.id}', '${c.date}', '${c.time}', '${c.venue}', '${c.venueFee || 0}')">修改</button>
          <button class="btn btn-sm btn-outline-danger flex-fill fw-bold" onclick="deleteClassRecord('${c.id}', this)">刪除</button>
        </div>
      </div>
    `).join('');
  } catch(err) { container.innerHTML = `<div class="text-danger text-center py-3">載入失敗：${err.message}</div>`; }
}

function markComplete(classId, btn) {
  customConfirm("確定要將這堂課標記為「已完成」嗎？", async () => {
    toggleBtnLoading(btn, true);
    try { await apiCall("completeClass", classId); loadPendingClasses(); } 
    catch(err) { customAlert("錯誤：" + err.message); toggleBtnLoading(btn, false); }
  });
}

function openEditModal(id, dt, tm, vnu, fee) {
  document.getElementById('editClassId').value = id; document.getElementById('editClassDate').value = dt.replace(/\//g, "-");
  document.getElementById('editClassTime').value = tm; document.getElementById('editClassVenue').value = vnu; document.getElementById('editClassVenueFee').value = fee;
  editModal.show();
}

async function confirmEditClass(btn) {
  toggleBtnLoading(btn, true);
  try {
    const res = await apiCall("editClassRecord", {
      id: document.getElementById('editClassId').value, date: document.getElementById('editClassDate').value,
      time: document.getElementById('editClassTime').value, venue: document.getElementById('editClassVenue').value,
      venueFee: document.getElementById('editClassVenueFee').value
    });
    customAlert(res.message);
    if(res.success) { editModal.hide(); loadPendingClasses(); }
  } catch(err) { customAlert("錯誤：" + err.message); }
  toggleBtnLoading(btn, false);
}

function deleteClassRecord(classId, btn) {
  customConfirm("確定要刪除這堂課嗎？\n日曆行程將一併移除。", async () => {
    toggleBtnLoading(btn, true);
    try { const msg = await apiCall("deleteClass", classId); customAlert(msg); loadPendingClasses(); } 
    catch(err) { customAlert("錯誤：" + err.message); toggleBtnLoading(btn, false); }
  });
}

async function loadAllStudentsStatus() {
  const tbody = document.getElementById('allStudentsStatusTable');
  tbody.innerHTML = '<tr><td colspan="3" class="text-center py-3"><span class="spinner-border spinner-border-sm"></span> 載入中...</td></tr>';
  try {
    const list = await apiCall("getAllStudentsStatus");
    if(list.length === 0) { tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">目前沒有資料</td></tr>'; return; }
    tbody.innerHTML = list.map(s => `<tr><td class="fw-bold">${s.name}</td><td class="text-muted">${s.completed} / ${s.bought}</td><td><b class="${s.remaining > 0 ? 'text-primary' : 'text-danger'}">${s.remaining}</b></td></tr>`).join('');
  } catch(err) { tbody.innerHTML = `<tr><td colspan="3" class="text-danger text-center">失敗：${err.message}</td></tr>`; }
}

async function loadReportData(btn) {
  if (!isSystemUnlocked) return;
  if(btn) toggleBtnLoading(btn, true);
  else {
    const sp = '<span class="spinner-border spinner-border-sm"></span>';
    document.getElementById('rev').innerHTML = sp; document.getElementById('exp').innerHTML = sp; document.getElementById('pro').innerHTML = sp;
  }
  
  try {
    const res = await apiCall("getReportData", document.getElementById('reportMonth').value);
    document.getElementById('rev').innerText = '$' + res.revenue.toLocaleString();
    document.getElementById('exp').innerText = '$' + res.expense.toLocaleString();
    document.getElementById('pro').innerText = '$' + res.profit.toLocaleString();
  } catch(err) {
    customAlert("錯誤：" + err.message);
    document.getElementById('rev').innerText = '-'; document.getElementById('exp').innerText = '-'; document.getElementById('pro').innerText = '-';
  } finally {
    if(btn) toggleBtnLoading(btn, false);
  }
}