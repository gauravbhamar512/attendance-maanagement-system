/* =============================================
   Student Attendance Portal — app.js
   Auto calculation + Records + PHP POST
   ============================================= */

// ── State ──────────────────────────────────────
let records = JSON.parse(localStorage.getItem('att_records') || '[]');
let editingId = null;
let searchQuery = '';

// ── DOM References ─────────────────────────────
const form          = document.getElementById('attendanceForm');
const nameEl        = document.getElementById('studentName');
const idEl          = document.getElementById('studentId');
const courseEl      = document.getElementById('course');
const totalEl       = document.getElementById('totalClasses');
const attendedEl    = document.getElementById('classesAttended');
const dateEl        = document.getElementById('attendanceDate');
const remarksEl     = document.getElementById('remarks');
const meterValue    = document.getElementById('meterValue');
const meterFill     = document.getElementById('meterFill');
const meterStatus   = document.getElementById('meterStatus');
const tbody         = document.getElementById('recordsTbody');
const searchInput   = document.getElementById('searchInput');
const exportBtn     = document.getElementById('exportBtn');
const resetBtn      = document.getElementById('resetBtn');

// ── Init ───────────────────────────────────────
(function init() {
  // Set default date to today
  dateEl.value = todayISO();

  // Live clock
  updateClock();
  setInterval(updateClock, 1000);

  // Auto-calculate when numbers change
  totalEl.addEventListener('input', calculatePercentage);
  attendedEl.addEventListener('input', calculatePercentage);

  // Search
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value.toLowerCase().trim();
    renderTable();
  });

  // Export
  exportBtn.addEventListener('click', exportCSV);

  // Reset
  resetBtn.addEventListener('click', resetForm);

  // Form submit
  form.addEventListener('submit', handleSubmit);

  // Initial render
  renderTable();
  updateStats();
})();

// ── Clock ──────────────────────────────────────
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2,'0');
  const m = String(now.getMinutes()).padStart(2,'0');
  const s = String(now.getSeconds()).padStart(2,'0');
  document.getElementById('liveClock').textContent = `${h}:${m}:${s}`;
}

// ── Auto Calculate Percentage ──────────────────
function calculatePercentage() {
  const total    = parseInt(totalEl.value) || 0;
  const attended = parseInt(attendedEl.value) || 0;

  clearFieldErrors();

  if (total <= 0) {
    resetMeter();
    return;
  }

  if (attended > total) {
    showFieldError('err-id', ''); // clear
    attendedEl.style.borderColor = 'var(--absent)';
    meterValue.textContent = 'ERR';
    meterFill.style.width = '0%';
    meterStatus.textContent = 'Attended cannot exceed total classes';
    meterStatus.style.color = 'var(--absent)';
    return;
  }

  attendedEl.style.borderColor = '';

  const pct = ((attended / total) * 100).toFixed(1);
  const pctNum = parseFloat(pct);

  // Update display
  meterValue.textContent = pct + '%';
  meterFill.style.width = Math.min(pctNum, 100) + '%';

  // Color tiers
  if (pctNum >= 75) {
    meterValue.className = 'meter-value good';
    meterFill.style.background = 'var(--present)';
    meterStatus.textContent = '✓ Meets minimum attendance requirement';
    meterStatus.style.color = 'var(--present)';
  } else if (pctNum >= 60) {
    meterValue.className = 'meter-value warning';
    meterFill.style.background = 'var(--late)';
    meterStatus.textContent = '⚠ Below required 75% — at risk';
    meterStatus.style.color = 'var(--late)';
  } else {
    meterValue.className = 'meter-value danger';
    meterFill.style.background = 'var(--absent)';
    meterStatus.textContent = '✗ Critical — attendance too low';
    meterStatus.style.color = 'var(--absent)';
  }

  return pct;
}

function resetMeter() {
  meterValue.textContent = '—';
  meterValue.className = 'meter-value';
  meterFill.style.width = '0%';
  meterFill.style.background = 'var(--accent)';
  meterStatus.textContent = '';
}

// ── Validation ─────────────────────────────────
function validateForm() {
  let valid = true;
  clearFieldErrors();

  if (!nameEl.value.trim()) {
    showFieldError('err-name', 'Student name is required');
    valid = false;
  }
  if (!idEl.value.trim()) {
    showFieldError('err-id', 'Student ID is required');
    valid = false;
  }
  if (!courseEl.value) {
    showFieldError('err-course', 'Please select a course');
    valid = false;
  }
  const total    = parseInt(totalEl.value);
  const attended = parseInt(attendedEl.value);

  if (!total || total < 1) {
    showFieldError('err-name', ''); // reuse space
    totalEl.style.borderColor = 'var(--absent)';
    valid = false;
  }
  if (isNaN(attended) || attended < 0) {
    attendedEl.style.borderColor = 'var(--absent)';
    valid = false;
  }
  if (attended > total) {
    showFieldError('err-id', 'Attended > total classes');
    valid = false;
  }
  if (!dateEl.value) {
    dateEl.style.borderColor = 'var(--absent)';
    valid = false;
  }

  return valid;
}

function showFieldError(id, msg) {
  const el = document.getElementById(id);
  if (el) el.textContent = msg;
}

function clearFieldErrors() {
  ['err-name','err-id','err-course'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
  });
  [totalEl, attendedEl, dateEl].forEach(el => el.style.borderColor = '');
}

// ── Handle Submit ──────────────────────────────
async function handleSubmit(e) {
  e.preventDefault();

  if (!validateForm()) {
    showToast('Please fix the errors before saving.', 'error');
    return;
  }

  const total    = parseInt(totalEl.value);
  const attended = parseInt(attendedEl.value);
  const pct      = ((attended / total) * 100).toFixed(1);
  const status   = document.querySelector('input[name="status"]:checked').value;

  const record = {
    id:        editingId || generateId(),
    studentId: idEl.value.trim(),
    name:      nameEl.value.trim(),
    course:    courseEl.value,
    total:     total,
    attended:  attended,
    pct:       parseFloat(pct),
    status:    status,
    date:      dateEl.value,
    remarks:   remarksEl.value.trim(),
    savedAt:   new Date().toISOString()
  };

  // Save locally
  if (editingId) {
    const idx = records.findIndex(r => r.id === editingId);
    if (idx > -1) records[idx] = record;
    editingId = null;
  } else {
    records.unshift(record);
  }

  saveToLocalStorage();
  renderTable();
  updateStats();
  resetForm();
  showToast(`Record saved for ${record.name}`, 'success');

  // POST to PHP backend (non-blocking)
  postToServer(record);
}

// ── POST to PHP ────────────────────────────────
async function postToServer(record) {
  try {
    const response = await fetch('save_attendance.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record)
    });
    if (!response.ok) throw new Error(`Server: ${response.status}`);
    const data = await response.json();
    if (data.success) {
      console.log('[PHP] Saved to DB, ID:', data.db_id);
    }
  } catch (err) {
    // Silent fail (offline or no PHP server) — data kept in localStorage
    console.warn('[PHP] Could not reach server:', err.message);
  }
}

// ── Delete Record ──────────────────────────────
function deleteRecord(id) {
  records = records.filter(r => r.id !== id);
  saveToLocalStorage();
  renderTable();
  updateStats();
  showToast('Record removed.', 'warning');
}

// ── Render Table ───────────────────────────────
function renderTable() {
  const filtered = records.filter(r => {
    if (!searchQuery) return true;
    return (
      r.name.toLowerCase().includes(searchQuery) ||
      r.studentId.toLowerCase().includes(searchQuery) ||
      r.course.toLowerCase().includes(searchQuery)
    );
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="9">
          <div class="empty-state">
            <div class="empty-icon">⬡</div>
            <p>${records.length === 0 ? 'No records yet. Add the first entry.' : 'No results match your search.'}</p>
          </div>
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((r, idx) => {
    const pctClass = r.pct >= 75 ? 'pct-good' : r.pct >= 60 ? 'pct-warn' : 'pct-danger';
    const chipClass = `chip-${r.status.toLowerCase()}`;
    const fmtDate = formatDate(r.date);

    return `
    <tr class="${idx === 0 && !searchQuery ? 'new-row' : ''}">
      <td style="color:var(--text-muted);font-size:11px">${filtered.length - idx}</td>
      <td class="name-cell" title="${escHtml(r.name)}">${escHtml(r.name)}</td>
      <td class="id-cell">${escHtml(r.studentId)}</td>
      <td style="color:var(--text-dim)">${escHtml(r.course)}</td>
      <td style="color:var(--text-dim)">${r.attended}/${r.total}</td>
      <td class="pct-cell ${pctClass}">${r.pct}%</td>
      <td><span class="status-chip ${chipClass}">${r.status}</span></td>
      <td style="color:var(--text-muted);font-size:11.5px">${fmtDate}</td>
      <td>
        <button class="btn-delete" onclick="deleteRecord('${r.id}')" title="Delete">×</button>
      </td>
    </tr>`;
  }).join('');
}

// ── Update Stats ───────────────────────────────
function updateStats() {
  const total   = records.length;
  const present = records.filter(r => r.status === 'Present').length;
  const absent  = records.filter(r => r.status === 'Absent').length;
  const late    = records.filter(r => r.status === 'Late').length;
  const avgPct  = total ? (records.reduce((s, r) => s + r.pct, 0) / total).toFixed(1) + '%' : '—';

  document.getElementById('statTotal').textContent   = total;
  document.getElementById('statPresent').textContent = present;
  document.getElementById('statAbsent').textContent  = absent;
  document.getElementById('statLate').textContent    = late;
  document.getElementById('statAvgPct').textContent  = avgPct;
}

// ── Export CSV ─────────────────────────────────
function exportCSV() {
  if (!records.length) {
    showToast('No records to export.', 'warning');
    return;
  }

  const headers = ['#','Student Name','Student ID','Course','Total Classes','Attended','Percentage','Status','Date','Remarks'];
  const rows = records.map((r, i) => [
    i + 1,
    `"${r.name}"`,
    r.studentId,
    `"${r.course}"`,
    r.total,
    r.attended,
    r.pct + '%',
    r.status,
    r.date,
    `"${r.remarks || ''}"`
  ]);

  const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `attendance_${todayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`Exported ${records.length} records.`, 'success');
}

// ── Reset Form ─────────────────────────────────
function resetForm() {
  nameEl.value     = '';
  idEl.value       = '';
  courseEl.value   = '';
  totalEl.value    = '';
  attendedEl.value = '';
  dateEl.value     = todayISO();
  remarksEl.value  = '';
  document.querySelector('input[name="status"][value="Present"]').checked = true;
  clearFieldErrors();
  resetMeter();
  editingId = null;
  document.querySelector('.btn-submit .btn-text').textContent = 'Save Record';
}

// ── Toast ──────────────────────────────────────
let toastTimer;
function showToast(msg, type = 'success') {
  const wrap = document.getElementById('toastWrap');
  const el   = document.getElementById('toastMsg');
  el.textContent = msg;
  el.className   = `toast-msg ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
  }, 3000);
}

// ── Helpers ────────────────────────────────────
function generateId() {
  return 'r_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
}

function todayISO() {
  return new Date().toISOString().split('T')[0];
}

function formatDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d} ${months[parseInt(m) - 1]} ${y}`;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

function saveToLocalStorage() {
  try {
    localStorage.setItem('att_records', JSON.stringify(records));
  } catch (e) {
    console.warn('localStorage full');
  }
}
