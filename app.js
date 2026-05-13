// ==========================================
// ⚠️ 請替換為你部署 GAS 得到的 Web App URL
// ==========================================
const GAS_API_URL = "https://script.google.com/a/*/macros/s/AKfycbwOgsBQJNuVwYdupntaTke6AxC57XYlWaKvxfed8nOZZkV3Cko8wupWobDZ0s1TU8URWA/exec";

// --- 共用 API 呼叫模組 ---
async function apiCall(action, payload = null) {
  try {
    const response = await fetch(GAS_API_URL, {
      method: "POST",
      redirect: "follow", 
      headers: { "Content-Type": "text/plain;charset=utf-8" }, 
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
// UI 控制與業務邏輯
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
    if (btn.dataset.originalText) {
      btn.innerHTML = btn.dataset.originalText;
    }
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

async function submitStudent(btn) {
  try {
    const form = document.getElementById('studentForm');
    const name = form.querySelector('[name="name"]').value;
    const social = form.querySelector('[name="social"]').value;

    if(!name) return customAlert("請輸入姓名");
    
    toggleBtnLoading(btn, true);
    const msg = await apiCall("addStudent", { name: name, social: social });
    customAlert(msg); 
    form.reset(); 
    initDropdowns();
  } catch(err) { 
    customAlert("錯誤：" + err.message); 
  } finally {
    toggleBtnLoading(btn, false);
  }
}

// ★★★ 強化版：建立購課訂單 (解決無反應問題) ★★★
function submitPackage(btn) {
  try {
    const form = document.getElementById('packageForm');
    // 使用 querySelector 確保手機瀏覽器 100% 能精準抓到欄位，避免默默當機
    const studentName = form.querySelector('[name="studentName"]').value;
    const date = form.querySelector('[name="date"]').value;
    const sessions = form.querySelector('[name="sessions"]').value;
    const price = form.querySelector('[name="price"]').value;

    if(!studentName || !date || !sessions || !price) {
      return customAlert("請填寫完整資訊");
    }
    
    const confirmMsg = `請確認訂單內容：\n\n學生：${studentName}\n日期：${date}\n堂數：${sessions} 堂\n金額：$${price}\n\n確認建立嗎？`;
    
    customConfirm(confirmMsg, async () => {
      toggleBtnLoading(btn, true);
      try {
        const payload = { 
          studentName: studentName, 
          date: date, 
          sessions: sessions, 
          price: price 
        };
        const msg = await apiCall("addPackage", payload);
        customAlert(msg); 
        form.reset();
      } catch(err) { 
        customAlert("寫入錯誤：" + err.message); 
      } finally {
        toggleBtnLoading(btn, false);
      }
    });
  } catch(err) {
    // 萬一有任何前端異常，強制顯示錯誤，不再裝死
    customAlert("前端執行異常：" + err.message);
  }
}

async function submitVenue(btn) {
  try {
    const form = document.getElementById('venueForm');
    const venueName = form.querySelector('[name="venueName"]').value;
    
    if(!venueName) return customAlert("請輸入場館名稱");
    
    toggleBtnLoading(btn, true);
    const msg = await apiCall("addVenue", venueName);
    customAlert(msg); 
    form.reset(); 
    initDropdowns();
  } catch(err) { 
    customAlert("錯誤：" + err.message); 
  } finally {
    toggleBtnLoading(btn, false);
  }
}

async function submitClass(btn) {
  try {
    const form = document.getElementById('classForm');
    const studentName = form.querySelector('[name="studentName"]').value;
    const date = form.querySelector('[name="date"]').value;
    const time = form.querySelector('[name="time"]').value;
    const venue = form.querySelector('[name="venue"]').value;
    const venueFee = form.querySelector('[name="venueFee"]').value || 0;

    if(!studentName || !date || !time) return customAlert("請填寫完整資訊");
    
    toggleBtnLoading(btn, true);
    const res = await apiCall("addClassRecord", { studentName, date, time, venue, venueFee });
    customAlert(res.message);
    if(res.success) { form.reset(); loadPendingClasses(); }
  } catch(err) { 
    customAlert("錯誤：" + err.message); 
  } finally {
    toggleBtnLoading(btn, false);
  }
}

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
  } catch(err) { 
    container.innerHTML = `<div class="text-danger text-center py-3">載入失敗：${err.message}</div>`; 
  }
}

function markComplete(classId, btn) {
  customConfirm("確定要將這堂課標記為「已完成」嗎？", async () => {
    toggleBtnLoading(btn, true);
    try { 
      await apiCall("completeClass", classId); 
      loadPendingClasses(); 
    } catch(err) { 
      customAlert("錯誤：" + err.message); 
      toggleBtnLoading(btn, false); 
    }
  });
}

function openEditModal(id, dt, tm, vnu, fee) {
  document.getElementById('editClassId').value = id; 
  document.getElementById('editClassDate').value = dt.replace(/\//g, "-");
  document.getElementById('editClassTime').value = tm; 
  document.getElementById('editClassVenue').value = vnu; 
  document.getElementById('editClassVenueFee').value = fee;
  editModal.show();
}

async function confirmEditClass(btn) {
  toggleBtnLoading(btn, true);
  try {
    const res = await apiCall("editClassRecord", {
      id: document.getElementById('editClassId').value, 
      date: document.getElementById('editClassDate').value,
      time: document.getElementById('editClassTime').value, 
      venue: document.getElementById('editClassVenue').value,
      venueFee: document.getElementById('editClassVenueFee').value
    });
    customAlert(res.message);
    if(res.success) { editModal.hide(); loadPendingClasses(); }
  } catch(err) { 
    customAlert("錯誤：" + err.message); 
  } finally {
    toggleBtnLoading(btn, false);
  }
}

function deleteClassRecord(classId, btn) {
  customConfirm("確定要刪除這堂課嗎？\n日曆行程將一併移除。", async () => {
    toggleBtnLoading(btn, true);
    try { 
      const msg = await apiCall("deleteClass", classId); 
      customAlert(msg); 
      loadPendingClasses(); 
    } catch(err) { 
      customAlert("錯誤：" + err.message); 
      toggleBtnLoading(btn, false); 
    }
  });
}

async function loadAllStudentsStatus() {
  const tbody = document.getElementById('allStudentsStatusTable');
  tbody.innerHTML = '<tr><td colspan="3" class="text-center py-3"><span class="spinner-border spinner-border-sm"></span> 載入中...</td></tr>';
  try {
    const list = await apiCall("getAllStudentsStatus");
    if(list.length === 0) { tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted">目前沒有資料</td></tr>'; return; }
    tbody.innerHTML = list.map(s => `<tr><td class="fw-bold">${s.name}</td><td class="text-muted">${s.completed} / ${s.bought}</td><td><b class="${s.remaining > 0 ? 'text-primary' : 'text-danger'}">${s.remaining}</b></td></tr>`).join('');
  } catch(err) { 
    tbody.innerHTML = `<tr><td colspan="3" class="text-danger text-center">失敗：${err.message}</td></tr>`; 
  }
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