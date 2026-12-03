// Personal Wallet v3.0-store — 100% Offline-First + PIN Lock + Custom UI Dialogs + Web Share Backup

// ============================================================================
// 1. Storage & IndexedDB Mirror Layer
// ============================================================================
const STORAGE_KEYS = {
  transactions: 'pw_v2_transactions',
  accounts: 'pw_v2_accounts',
  investState: 'pw_v2_invest_state',
  installments: 'pw_v2_installments',
  recurringBills: 'pw_v2_recurring_bills',
  categories: 'pw_v2_categories',
  fixedReserve: 'pw_v2_fixed_reserve',
  initialized: 'pw_v2_initialized',
  quickShortcuts: 'pw_v2_quick_shortcuts',
  uiPreferences: 'pw_v2_ui_preferences',
  pinCode: 'pw_v3_pin_code',
  onboardingDone: 'pw_v3_onboarding_done'
};

function safeStorageGet(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch (e) {
    console.warn('LocalStorage read error:', key, e);
    return fallback;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
    mirrorToIndexedDB(key, value);
    return true;
  } catch (e) {
    console.error('LocalStorage write error:', key, e);
    return false;
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
    removeFromIndexedDB(key);
  } catch (_) {}
}

function safeJSON(key, fallback, validator = null) {
  const raw = safeStorageGet(key, null);
  if (raw === null || raw === '') return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (validator && !validator(parsed)) throw new Error('Invalid schema');
    return parsed;
  } catch (e) {
    safeStorageSet(key + '_recovery_' + Date.now(), raw);
    return fallback;
  }
}

const IDB_NAME = 'PersonalWalletDB_v2';
const IDB_STORE = 'kv_store';
function openWalletIDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB unsupported'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function mirrorToIndexedDB(key, value) {
  try {
    const db = await openWalletIDB();
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(value, key);
  } catch (_) {}
}

async function removeFromIndexedDB(key) {
  try {
    const db = await openWalletIDB();
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(key);
  } catch (_) {}
}

async function restoreFromIndexedDBIfNeeded() {
  if (safeStorageGet(STORAGE_KEYS.initialized, null) === '1') return false;
  try {
    const db = await openWalletIDB();
    const tx = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const keys = Object.values(STORAGE_KEYS);
    let restoredAny = false;
    for (const k of keys) {
      const val = await new Promise(res => {
        const r = store.get(k);
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      });
      if (val !== null && val !== undefined) {
        localStorage.setItem(k, val);
        restoredAny = true;
      }
    }
    return restoredAny;
  } catch (_) {
    return false;
  }
}

// ============================================================================
// 1B. Custom UI Dialogs, Toast, PIN Security & Onboarding (Store UX)
// ============================================================================
let toastTimer = null;
function showToast(message, type = 'info') {
  const el = document.getElementById('appToast');
  if (!el) return;
  el.textContent = message;
  el.className = 'app-toast show' + (type === 'error' ? ' is-error' : type === 'success' ? ' is-success' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
  }, 2600);
}

function showAppDialog({ eyebrow = 'PERSONAL WALLET', title = 'แจ้งเตือน', message = '', mode = 'alert', defaultValue = '', inputType = 'text', selectOptions = [], selectLabel = 'เลือกบัญชี', okText = 'ตกลง', cancelText = 'ยกเลิก', isDanger = false }) {
  return new Promise(resolve => {
    const modal = document.getElementById('appDialogModal');
    if (!modal) return resolve(mode === 'confirm' ? false : null);

    document.getElementById('appDialogEyebrow').textContent = eyebrow;
    document.getElementById('appDialogTitle').textContent = title;
    document.getElementById('appDialogMessage').textContent = message;

    const inputWrap = document.getElementById('appDialogInputWrap');
    const inputEl = document.getElementById('appDialogInput');
    const selectWrap = document.getElementById('appDialogSelectWrap');
    const selectEl = document.getElementById('appDialogSelect');
    const actionsEl = document.getElementById('appDialogActions');

    inputWrap.style.display = mode === 'prompt' ? 'block' : 'none';
    selectWrap.style.display = mode === 'select' ? 'block' : 'none';

    if (mode === 'prompt') {
      inputEl.type = inputType;
      inputEl.value = defaultValue;
    }
    if (mode === 'select') {
      document.getElementById('appDialogSelectLabel').textContent = selectLabel;
      selectEl.innerHTML = selectOptions.map(o => `<option value="${escapeHTML(o.value)}">${escapeHTML(o.label)}</option>`).join('');
      if (defaultValue) selectEl.value = defaultValue;
    }

    const closeWith = (val) => {
      modal.style.display = 'none';
      resolve(val);
    };

    actionsEl.innerHTML = '';
    if (mode !== 'alert') {
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'secondary-btn';
      cancelBtn.textContent = cancelText;
      cancelBtn.onclick = () => closeWith(mode === 'confirm' ? false : null);
      actionsEl.appendChild(cancelBtn);
    }

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'primary-btn';
    okBtn.style.marginTop = '0';
    if (isDanger) {
      okBtn.style.background = 'linear-gradient(135deg,#e9435b,#b91f3b)';
      okBtn.style.borderColor = '#ff7083';
    }
    okBtn.textContent = okText;
    okBtn.onclick = () => {
      if (mode === 'confirm') closeWith(true);
      else if (mode === 'prompt') closeWith(inputEl.value);
      else if (mode === 'select') closeWith(selectEl.value);
      else closeWith(true);
    };
    actionsEl.appendChild(okBtn);

    modal.style.display = 'flex';
    if (mode === 'prompt') setTimeout(() => { inputEl.focus(); inputEl.select(); }, 50);
  });
}

function appAlert(message, title = 'แจ้งเตือน') {
  return showAppDialog({ title, message, mode: 'alert', okText: 'ตกลง' });
}

function appConfirm(message, title = 'ยืนยันรายการ', isDanger = false) {
  return showAppDialog({ title, message, mode: 'confirm', okText: 'ยืนยัน', cancelText: 'ยกเลิก', isDanger });
}

function appPrompt(message, defaultValue = '', title = 'กรอกข้อมูล', inputType = 'text') {
  return showAppDialog({ title, message, mode: 'prompt', defaultValue, inputType, okText: 'บันทึก', cancelText: 'ยกเลิก' });
}

function appSelectAccountPrompt(message, title = 'เลือกบัญชีตัดจ่าย') {
  if (!accounts.length) return Promise.resolve('');
  if (accounts.length === 1) return Promise.resolve(accounts[0].id);
  const mainId = (accounts.find(a => a.id === 'acc-main-bank') || accounts[0]).id;
  return showAppDialog({
    title,
    message,
    mode: 'select',
    defaultValue: mainId,
    selectLabel: 'ตัดเงินจากบัญชี',
    selectOptions: accounts.map(a => ({ value: a.id, label: `${a.name} (${fmtMoney(accountBalance(a))} ฿)` })),
    okText: 'ยืนยันชำระ',
    cancelText: 'ยกเลิก'
  });
}

// --- PIN Lock Logic ---
let pinEntryBuffer = '';
let pinMode = 'unlock'; // 'unlock' | 'setup1' | 'setup2' | 'disable'
let pinTempFirst = '';

function updatePinDots() {
  const dots = document.querySelectorAll('#pinDots span');
  dots.forEach((d, idx) => d.classList.toggle('filled', idx < pinEntryBuffer.length));
}

function updatePinSettingsUI() {
  const hasPin = /^\d{4}$/.test(safeStorageGet(STORAGE_KEYS.pinCode, ''));
  const badge = document.getElementById('pinStatusBadge');
  const setupBtn = document.getElementById('pinSetupBtn');
  const disableBtn = document.getElementById('pinDisableBtn');
  const lockHeaderBtn = document.getElementById('headerLockBtn');

  if (badge) {
    badge.textContent = hasPin ? 'เปิดใช้งานอยู่' : 'ปิดใช้งานอยู่';
    badge.style.color = hasPin ? '#6ee7b7' : '#94a3b8';
    badge.style.borderColor = hasPin ? 'rgba(52,211,153,.4)' : 'rgba(148,163,184,.3)';
  }
  if (setupBtn) setupBtn.textContent = hasPin ? 'เปลี่ยนรหัส PIN 4 หลัก' : 'ตั้งรหัส PIN 4 หลัก';
  if (disableBtn) disableBtn.style.display = hasPin ? 'inline-block' : 'none';
  if (lockHeaderBtn) lockHeaderBtn.style.display = hasPin ? 'grid' : 'none';
}

function openPinOverlay(mode) {
  pinMode = mode;
  pinEntryBuffer = '';
  if (mode === 'setup1') pinTempFirst = '';
  updatePinDots();
  document.getElementById('pinErrorMsg').textContent = '';
  const cancelBtn = document.getElementById('pinCancelBtn');
  cancelBtn.style.visibility = mode === 'unlock' ? 'hidden' : 'visible';

  const titleEl = document.getElementById('pinLockTitle');
  const subEl = document.getElementById('pinLockSubtitle');
  if (mode === 'unlock') {
    titleEl.textContent = 'ปลดล็อก Personal Wallet';
    subEl.textContent = 'กรอกรหัส PIN 4 หลักเพื่อเข้าใช้งาน';
  } else if (mode === 'setup1') {
    titleEl.textContent = 'ตั้งรหัส PIN ใหม่';
    subEl.textContent = 'กำหนดรหัสตัวเลข 4 หลัก';
  } else if (mode === 'setup2') {
    titleEl.textContent = 'ยืนยันรหัส PIN อีกครั้ง';
    subEl.textContent = 'กรอกรหัส 4 หลักเดิมเพื่อยืนยัน';
  } else if (mode === 'disable') {
    titleEl.textContent = 'ยืนยันปิดรหัส PIN';
    subEl.textContent = 'กรอกรหัส PIN ปัจจุบันเพื่อปิดการล็อก';
  }

  document.getElementById('pinLockOverlay').style.display = 'flex';
}

function cancelPinSetup() {
  if (pinMode === 'unlock') return;
  document.getElementById('pinLockOverlay').style.display = 'none';
  pinEntryBuffer = '';
}

function lockAppNow() {
  if (/^\d{4}$/.test(safeStorageGet(STORAGE_KEYS.pinCode, ''))) {
    openPinOverlay('unlock');
  }
}

function backspacePinDigit() {
  pinEntryBuffer = pinEntryBuffer.slice(0, -1);
  updatePinDots();
  document.getElementById('pinErrorMsg').textContent = '';
}

function pressPinDigit(digit) {
  if (pinEntryBuffer.length >= 4) return;
  pinEntryBuffer += digit;
  updatePinDots();

  if (pinEntryBuffer.length === 4) {
    const entered = pinEntryBuffer;
    setTimeout(() => {
      const savedPin = safeStorageGet(STORAGE_KEYS.pinCode, '');
      if (pinMode === 'unlock') {
        if (entered === savedPin) {
          document.getElementById('pinLockOverlay').style.display = 'none';
          pinEntryBuffer = '';
        } else {
          pinEntryBuffer = '';
          updatePinDots();
          document.getElementById('pinErrorMsg').textContent = 'รหัส PIN ไม่ถูกต้อง ลองใหม่อีกครั้งค่ะ';
        }
      } else if (pinMode === 'setup1') {
        pinTempFirst = entered;
        openPinOverlay('setup2');
      } else if (pinMode === 'setup2') {
        if (entered === pinTempFirst) {
          safeStorageSet(STORAGE_KEYS.pinCode, entered);
          document.getElementById('pinLockOverlay').style.display = 'none';
          updatePinSettingsUI();
          showToast('ตั้งรหัส PIN เรียบร้อยแล้วค่ะ', 'success');
        } else {
          document.getElementById('pinErrorMsg').textContent = 'รหัส PIN ไม่ตรงกัน กรุณาตั้งใหม่ค่ะ';
          setTimeout(() => openPinOverlay('setup1'), 700);
        }
      } else if (pinMode === 'disable') {
        if (entered === savedPin) {
          safeStorageRemove(STORAGE_KEYS.pinCode);
          document.getElementById('pinLockOverlay').style.display = 'none';
          updatePinSettingsUI();
          showToast('ปิดการใช้รหัส PIN แล้วค่ะ', 'info');
        } else {
          pinEntryBuffer = '';
          updatePinDots();
          document.getElementById('pinErrorMsg').textContent = 'รหัส PIN ปัจจุบันไม่ถูกต้องค่ะ';
        }
      }
    }, 120);
  }
}

function startPinSetupFlow() { openPinOverlay('setup1'); }
function disablePinFlow() { openPinOverlay('disable'); }

// --- First-Run Onboarding & Sample Demo Data ---
function checkOnboardingIfNeeded() {
  const done = safeStorageGet(STORAGE_KEYS.onboardingDone, null) === '1';
  if (!done && accounts.length === 0 && transactions.length === 0) {
    document.getElementById('onboardingModal').style.display = 'flex';
  }
}

function completeOnboardingSetup() {
  const name = document.getElementById('obAccountName').value.trim() || 'บัญชีธนาคารหลัก';
  const type = document.getElementById('obAccountType').value || 'bank';
  const opening = Number(document.getElementById('obAccountOpening').value) || 0;
  const cashVal = Number(document.getElementById('obCashWallet').value);

  accounts.push({
    id: 'acc-main-bank',
    name,
    type,
    opening: Number(opening.toFixed(2)),
    hiddenTxKeys: []
  });

  if (Number.isFinite(cashVal) && cashVal > 0) {
    accounts.push({
      id: 'acc-cash-' + Date.now(),
      name: 'เงินสดติดตัว',
      type: 'cash',
      opening: Number(cashVal.toFixed(2)),
      hiddenTxKeys: []
    });
  }

  saveAccounts();
  safeStorageSet(STORAGE_KEYS.onboardingDone, '1');
  document.getElementById('onboardingModal').style.display = 'none';
  refreshEverything();
  showToast('พร้อมใช้งานแล้วค่ะ! เริ่มจดรายการแรกได้เลย', 'success');
}

async function loadSampleDemoData() {
  const modalOpen = document.getElementById('onboardingModal')?.style.display === 'flex';
  if (!modalOpen && (accounts.length > 0 || transactions.length > 0)) {
    const ok = await appConfirm('ข้อมูลปัจจุบันในเครื่องจะถูกแทนที่ด้วยข้อมูลตัวอย่างสำหรับทดลองใช้งาน ยืนยันไหมคะ?', 'โหลดข้อมูลตัวอย่าง', true);
    if (!ok) return;
  }

  const today = new Date();
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const todayStr = localDateKey(today);

  accounts = [
    { id: 'acc-main-bank', name: 'บัญชีธนาคารหลัก', type: 'bank', opening: 18500, hiddenTxKeys: [] },
    { id: 'acc-cash-1', name: 'เงินสดติดตัว', type: 'cash', opening: 1500, hiddenTxKeys: [] }
  ];
  investState = {
    'กองทุนดัชนีหุ้น': { base: 12000, hiddenKeys: [] }
  };
  installments = [
    {
      id: 'inst-demo-1',
      name: 'ผ่อนสมาร์ทโฟน 0%',
      totalInstallments: 10,
      paidCount: 6,
      regularAmount: 1500,
      lastAmount: 1500,
      dueDay: 25,
      nextDueDate: `${ym}-25`,
      note: 'ตัวอย่างรายการผ่อนชำระ'
    }
  ];
  recurringBills = [
    {
      id: 'rec-demo-1',
      name: 'ค่าอินเทอร์เน็ตมือถือ',
      frequency: 'monthly',
      amount: 299,
      dueDay: 15,
      weekday: 1,
      txType: 'รายจ่าย',
      category: 'ค่าเน็ต/รายเดือน',
      nextDueDate: `${ym}-15`,
      note: 'ตัวอย่างบิลรายเดือน'
    },
    {
      id: 'rec-demo-2',
      name: 'ออม DCA กองทุนดัชนี',
      frequency: 'monthly',
      amount: 1000,
      dueDay: 28,
      weekday: 1,
      txType: 'ลงทุน',
      category: 'กองทุนดัชนีหุ้น',
      nextDueDate: `${ym}-28`,
      note: 'ตัวอย่างออมลงทุนประจำ'
    }
  ];
  transactions = [
    { id: 'tx-demo-1', date: `${ym}-01`, time: '09:00', type: 'รายรับ', category: 'รายรับหลักประจำเดือน', accountId: 'acc-main-bank', amount: 25000, note: 'เงินเดือนตัวอย่าง' },
    { id: 'tx-demo-2', date: todayStr, time: '08:30', type: 'รายจ่าย', category: 'อาหาร/ของกิน', accountId: 'acc-cash-1', amount: 120, note: 'ข้าวเช้า + กาแฟ' },
    { id: 'tx-demo-3', date: todayStr, time: '12:15', type: 'รายจ่าย', category: 'ค่าเดินทาง/น้ำมัน', accountId: 'acc-main-bank', amount: 300, note: 'เติมน้ำมัน' }
  ];
  fixedMonthlyReserve = 2000;

  saveAccounts();
  saveInvestState();
  saveInstallments();
  saveRecurringBills();
  saveTransactions();
  safeStorageSet(STORAGE_KEYS.fixedReserve, String(fixedMonthlyReserve));
  safeStorageSet(STORAGE_KEYS.initialized, '1');
  safeStorageSet(STORAGE_KEYS.onboardingDone, '1');

  document.getElementById('onboardingModal').style.display = 'none';
  refreshEverything();
  showToast('โหลดข้อมูลตัวอย่างเรียบร้อยแล้วค่ะ!', 'success');
}

// ============================================================================
// 2. Default Categories & Voice Keywords
// ============================================================================
const DEFAULT_CATEGORY_GROUPS = {
  expense: [
    { name: 'อาหาร/ของกิน', keywords: ['อาหาร', 'ข้าว', 'กับข้าว', 'กาแฟ', 'เครื่องดื่ม', 'กิน'] },
    { name: 'ค่าเดินทาง/น้ำมัน', keywords: ['เดินทาง', 'รถเมล์', 'น้ำมัน', 'แท็กซี่', 'ทางด่วน'] },
    { name: 'ค่าเน็ต/รายเดือน', keywords: ['เน็ต', 'ค่าเน็ต', 'อินเทอร์เน็ต', 'โทรศัพท์', 'รายเดือน'] },
    { name: 'ผ่อนของ/หนี้สิน', keywords: ['ผ่อน', 'ค่างวด', 'หนี้', 'มือถือ', 'อุปกรณ์'] },
    { name: 'ของใช้/อื่นๆ', keywords: ['อื่นๆ', 'ซื้อของ', 'ค่าใช้จ่าย', 'ของใช้'] }
  ],
  income: [
    { name: 'รายรับหลักประจำเดือน', keywords: ['รายรับหลัก', 'เงินเดือน', 'เงินประจำ', 'เงินเข้าประจำ'] },
    { name: 'รายได้เสริม', keywords: ['รายได้เสริม', 'ค่าจ้าง', 'ฟรีแลนซ์', 'โบนัส'] },
    { name: 'ยอดขายออนไลน์', keywords: ['ขายสินค้า', 'ยอดขาย', 'ขายของ', 'ออนไลน์'] },
    { name: 'รายรับอื่นๆ', keywords: ['รายรับอื่น', 'ได้เงิน', 'รับเงิน'] }
  ],
  transfer: [
    { name: 'โอนระหว่างบัญชี', keywords: ['โอนเงิน', 'โอนบัญชี', 'ย้ายเงิน', 'โอนเข้า', 'โอนออก'] },
    { name: 'โอนเงินสำรอง', keywords: ['โอนเงินเก็บ', 'เก็บเงิน', 'เงินสำรอง'] }
  ],
  investment: [
    { name: 'กองทุนดัชนีหุ้น', keywords: ['กองทุน', 'ดัชนี', 'ลงทุน', 'ออมลงทุน'] },
    { name: 'หุ้นไทย', keywords: ['หุ้นไทย', 'ซื้อหุ้น', 'หุ้น'] },
    { name: 'ทองคำ', keywords: ['ทองคำ', 'ทอง'] }
  ]
};

// ============================================================================
// 3. Application State & Seed Initialization
// ============================================================================
let transactions = [];
let accounts = [];
let investState = {};
let installments = [];
let recurringBills = [];
let categoryGroups = {};
let fixedMonthlyReserve = 0;

let currentType = 'รายจ่าย';
let activeQuickShortcutGroup = 'expense';
const QUICK_GROUPS = { expense: 'รายจ่าย', income: 'รายรับ', transfer: 'โอนเงิน' };
let quickShortcuts = loadQuickShortcuts();
let uiPreferences = loadUiPreferences();
let expression = '';
let calendarCursor = new Date();
let selectedCalendarDate = localDateKey(new Date());
let openActionDrawerKey = '';
let activeKeywordSubTab = 'expense';
let openKeywordCatKey = '';
let showZeroInvestAssets = false;
let showZeroAccounts = false;

function loadUiPreferences() {
  const saved = safeJSON(STORAGE_KEYS.uiPreferences, {}, v => v && typeof v === 'object') || {};
  const count = Number(saved.recentCount);
  return {
    showQuickShortcuts: saved.showQuickShortcuts !== false,
    recentCount: [3, 5, 10, 15, 20].includes(count) ? count : 3,
    collapsed: saved.collapsed && typeof saved.collapsed === 'object' ? saved.collapsed : {}
  };
}
function saveUiPreferences() { safeStorageSet(STORAGE_KEYS.uiPreferences, JSON.stringify(uiPreferences)); }
function applyInitialCollapseStates() {
  document.querySelectorAll('.collapsible-body').forEach(body => {
    const isOpen = uiPreferences.collapsed[body.id] === true;
    body.style.display = isOpen ? 'block' : 'none';
    const chev = document.getElementById('chev-' + body.id);
    if (chev) chev.classList.toggle('is-open', isOpen);
  });
  const recentBody = document.getElementById('recentHistoryCollapse');
  if (recentBody) {
    const isOpen = uiPreferences.collapsed.recentHistoryCollapse === true;
    recentBody.style.display = isOpen ? 'block' : 'none';
    document.getElementById('chev-recentHistoryCollapse')?.classList.toggle('is-open', isOpen);
  }
}
function toggleSectionCollapse(bodyId) {
  const body = document.getElementById(bodyId);
  const chev = document.getElementById('chev-' + bodyId);
  if (!body) return;
  const isHidden = getComputedStyle(body).display === 'none';
  body.style.display = isHidden ? 'block' : 'none';
  if (chev) chev.classList.toggle('is-open', isHidden);
  uiPreferences.collapsed[bodyId] = isHidden;
  saveUiPreferences();
}
function setQuickShortcutsVisibility(show) {
  uiPreferences.showQuickShortcuts = !!show;
  saveUiPreferences();
  renderQuickShortcutBar();
  renderQuickShortcutSettings();
}
function setRecentHistoryCount(value) {
  const count = Number(value);
  uiPreferences.recentCount = [3, 5, 10, 15, 20].includes(count) ? count : 3;
  saveUiPreferences();
  renderRecentHistory();
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function loadQuickShortcuts() {
  const defaults = { expense: [], income: [], transfer: [] };
  for (const key of Object.keys(defaults)) {
    defaults[key] = Array.from({ length: 3 }, (_, i) => ({ id: `${key}-${i}`, label: '', fromAccountId: '', toAccountId: '', category: '', amount: 0, note: '' }));
  }
  const saved = safeJSON(STORAGE_KEYS.quickShortcuts, null, v => v && typeof v === 'object');
  if (!saved) return defaults;
  for (const key of Object.keys(defaults)) {
    if (Array.isArray(saved[key])) defaults[key] = defaults[key].map((d, i) => ({ ...d, ...(saved[key][i] || {}) }));
  }
  return defaults;
}
function loadQuickShortcutsFromObject(saved) {
  const result = {};
  for (const group of Object.keys(QUICK_GROUPS)) {
    result[group] = Array.from({ length: 3 }, (_, i) => ({ id: `${group}-${i}`, label: '', fromAccountId: '', toAccountId: '', category: '', amount: 0, note: '', ...(Array.isArray(saved[group]) ? (saved[group][i] || {}) : {}) }));
  }
  return result;
}
function saveQuickShortcuts() {
  safeStorageSet(STORAGE_KEYS.quickShortcuts, JSON.stringify(quickShortcuts));
}
function renderQuickShortcutBar() {
  const root = document.getElementById('quickShortcutBar');
  if (!root) return;
  const group = activeQuickShortcutGroup;
  root.className = `quick-shortcut-bar quick-${group}`;
  root.style.display = uiPreferences.showQuickShortcuts ? 'grid' : 'none';
  root.innerHTML = (quickShortcuts[group] || []).map((item, index) => {
    const label = String(item.label || '').trim();
    return `<button type="button" class="quick-shortcut-btn" ${label ? '' : 'disabled'} onclick="applyQuickShortcut('${group}',${index})" title="${escapeHTML(label || 'ยังไม่ได้ตั้งค่า')}"><span>${escapeHTML(label || `ปุ่ม ${index + 1}`)}</span></button>`;
  }).join('');
}
function renderQuickShortcutSettings() {
  const root = document.getElementById('quickShortcutSettings');
  if (!root) return;
  const groups = Object.keys(QUICK_GROUPS);
  root.innerHTML = `<div class="quick-visibility-row"><span>แสดงปุ่มลัดในหน้าจดบัญชี</span><button type="button" class="visibility-toggle ${uiPreferences.showQuickShortcuts ? 'is-on' : ''}" onclick="setQuickShortcutsVisibility(${!uiPreferences.showQuickShortcuts})">${uiPreferences.showQuickShortcuts ? 'แสดงอยู่' : 'ซ่อนอยู่'}</button></div>` + groups.map(group => {
    const categoryKey = group === 'expense' ? 'expense' : group === 'income' ? 'income' : 'transfer';
    const cats = categoryGroups[categoryKey] || [];
    return `<section class="quick-setting-group quick-${group}"><h4>${QUICK_GROUPS[group]}</h4>${quickShortcuts[group].map((item, index) => {
      const categoryOptions = cats.map(c => `<option value="${escapeHTML(c.name)}" ${item.category === c.name ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('');
      const accOpts = (selected) => accounts.map(a => `<option value="${escapeHTML(a.id)}" ${selected === a.id ? 'selected' : ''}>${escapeHTML(a.name)}</option>`).join('');
      return `<div class="quick-setting-card"><div class="quick-setting-title"><b>ปุ่ม ${index + 1}</b><span>ชื่อบนปุ่มไม่เกิน 8 ตัวอักษร</span></div>
        <label>ชื่อปุ่ม</label><input type="text" maxlength="8" value="${escapeHTML(item.label || '')}" data-q="label" data-group="${group}" data-index="${index}" placeholder="เช่น กาแฟ">
        ${group === 'transfer' ? `<label>บัญชีต้นทาง</label><select data-q="fromAccountId" data-group="${group}" data-index="${index}"><option value="">เลือกบัญชีต้นทาง</option>${accOpts(item.fromAccountId)}</select><label>บัญชีปลายทาง</label><select data-q="toAccountId" data-group="${group}" data-index="${index}"><option value="">เลือกบัญชีปลายทาง</option>${accOpts(item.toAccountId)}</select>` : `<label>บัญชี</label><select data-q="fromAccountId" data-group="${group}" data-index="${index}"><option value="">ใช้บัญชีที่เลือกอยู่</option>${accOpts(item.fromAccountId)}</select>`}
        <label>หมวดหมู่</label><select data-q="category" data-group="${group}" data-index="${index}"><option value="">${group === 'transfer' ? 'เลือกหมวดหมู่โอน' : 'เลือกหมวดหมู่'}</option>${categoryOptions}</select>
        <label>ยอดเงินเริ่มต้น (บาท)</label><input type="number" min="0" step="0.01" value="${Number(item.amount) || 0}" data-q="amount" data-group="${group}" data-index="${index}">
        <label>คำอธิบายเริ่มต้น</label><input type="text" maxlength="120" value="${escapeHTML(item.note || '')}" data-q="note" data-group="${group}" data-index="${index}" placeholder="รายละเอียดเพิ่มเติม">
      </div>`;
    }).join('')}</section>`;
  }).join('');
  root.querySelectorAll('[data-q]').forEach(el => {
    el.addEventListener('change', saveQuickShortcutField);
    if (el.dataset.q === 'label' || el.dataset.q === 'note' || el.dataset.q === 'amount') el.addEventListener('input', saveQuickShortcutField);
  });
}
function saveQuickShortcutField(event) {
  const el = event.currentTarget, group = el.dataset.group, index = Number(el.dataset.index), key = el.dataset.q;
  if (!quickShortcuts[group] || !quickShortcuts[group][index]) return;
  let value = el.value;
  if (key === 'label') value = Array.from(value).slice(0, 8).join('');
  if (key === 'amount') value = Math.max(0, Number(value) || 0);
  quickShortcuts[group][index][key] = value;
  saveQuickShortcuts();
  renderQuickShortcutBar();
}
function applyQuickShortcut(group, index) {
  const item = quickShortcuts[group]?.[index];
  if (!item || !item.label) return;
  if (group === 'transfer') {
    fillAccountSelects();
    const modal = document.getElementById('transferModal');
    document.getElementById('transferFrom').value = item.fromAccountId || document.getElementById('transferFrom').value;
    document.getElementById('transferTo').value = item.toAccountId || document.getElementById('transferTo').value;
    document.getElementById('transferCategory').value = item.category || document.getElementById('transferCategory').value;
    document.getElementById('transferAmount').value = Number(item.amount) || '';
    document.getElementById('transferNote').value = item.note || '';
    document.getElementById('transferDate').value = localDateKey(new Date());
    modal.style.display = 'flex';
    return;
  }
  setType(group === 'income' ? 'รายรับ' : 'รายจ่าย');
  activeQuickShortcutGroup = group;
  refreshCategorySelect(item.category || undefined);
  if (item.fromAccountId && accounts.some(a => a.id === item.fromAccountId)) document.getElementById('txAccount').value = item.fromAccountId;
  expression = Number(item.amount) > 0 ? String(Number(item.amount)) : '';
  document.getElementById('expr').innerText = '';
  document.getElementById('display').innerText = expression || '0';
  document.getElementById('note').value = item.note || '';
  document.getElementById('txDate').value = localDateKey(new Date());
  updateNoteClearBtn();
  renderQuickShortcutBar();
}

function fmtMoney(n) {
  return (Number(n) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function localDateKey(d) {
  const x = new Date(d);
  const valid = Number.isNaN(x.getTime()) ? new Date() : x;
  return `${valid.getFullYear()}-${String(valid.getMonth() + 1).padStart(2, '0')}-${String(valid.getDate()).padStart(2, '0')}`;
}

function formatThaiDate(dateStr) {
  if (!dateStr) return '';
  const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return dateStr;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}

function seedInitialDataIfFirstRun() {
  if (safeStorageGet(STORAGE_KEYS.initialized, null) === '1') return;
  const seedAccounts = JSON.parse(JSON.stringify(APP_CONFIG.defaultAccounts || []));
  const seedInvest = JSON.parse(JSON.stringify(APP_CONFIG.defaultInvestState || {}));
  const seedInst = JSON.parse(JSON.stringify(APP_CONFIG.defaultInstallments || []));
  const seedRec = JSON.parse(JSON.stringify(APP_CONFIG.defaultRecurringBills || []));
  const seedCats = JSON.parse(JSON.stringify(DEFAULT_CATEGORY_GROUPS));
  const seedReserve = Number(APP_CONFIG.defaultFixedReserve) || 0;

  safeStorageSet(STORAGE_KEYS.transactions, JSON.stringify([]));
  safeStorageSet(STORAGE_KEYS.accounts, JSON.stringify(seedAccounts));
  safeStorageSet(STORAGE_KEYS.investState, JSON.stringify(seedInvest));
  safeStorageSet(STORAGE_KEYS.installments, JSON.stringify(seedInst));
  safeStorageSet(STORAGE_KEYS.recurringBills, JSON.stringify(seedRec));
  safeStorageSet(STORAGE_KEYS.categories, JSON.stringify(seedCats));
  safeStorageSet(STORAGE_KEYS.fixedReserve, String(seedReserve));
  safeStorageSet(STORAGE_KEYS.initialized, '1');
}

function loadAllStateFromStorage() {
  transactions = safeJSON(STORAGE_KEYS.transactions, [], Array.isArray);
  accounts = safeJSON(STORAGE_KEYS.accounts, JSON.parse(JSON.stringify(APP_CONFIG.defaultAccounts || [])), Array.isArray);
  investState = safeJSON(STORAGE_KEYS.investState, JSON.parse(JSON.stringify(APP_CONFIG.defaultInvestState || {})), v => v && typeof v === 'object');
  installments = safeJSON(STORAGE_KEYS.installments, JSON.parse(JSON.stringify(APP_CONFIG.defaultInstallments || [])), Array.isArray);

  const rawRec = safeStorageGet(STORAGE_KEYS.recurringBills, null);
  if (rawRec === null) {
    recurringBills = JSON.parse(JSON.stringify(APP_CONFIG.defaultRecurringBills || []));
    saveRecurringBills();
  } else {
    recurringBills = safeJSON(STORAGE_KEYS.recurringBills, [], Array.isArray);
  }

  categoryGroups = safeJSON(STORAGE_KEYS.categories, JSON.parse(JSON.stringify(DEFAULT_CATEGORY_GROUPS)), v => v && typeof v === 'object');
  const resRaw = safeStorageGet(STORAGE_KEYS.fixedReserve, String(APP_CONFIG.defaultFixedReserve || 0));
  fixedMonthlyReserve = Number.isFinite(Number(resRaw)) ? Number(resRaw) : 0;
}

function saveTransactions() { safeStorageSet(STORAGE_KEYS.transactions, JSON.stringify(transactions)); }
function saveAccounts() { safeStorageSet(STORAGE_KEYS.accounts, JSON.stringify(accounts)); }
function saveInvestState() { safeStorageSet(STORAGE_KEYS.investState, JSON.stringify(investState)); }
function saveInstallments() { safeStorageSet(STORAGE_KEYS.installments, JSON.stringify(installments)); }
function saveRecurringBills() { safeStorageSet(STORAGE_KEYS.recurringBills, JSON.stringify(recurringBills)); }
function saveCategoryGroups() { safeStorageSet(STORAGE_KEYS.categories, JSON.stringify(categoryGroups)); }

// ============================================================================
// 4. Installment & Recurring Bill Calculations
// ============================================================================
function calcInstallmentMetrics(plan) {
  const total = Math.max(1, Number(plan.totalInstallments) || 1);
  const paid = Math.min(total, Math.max(0, Number(plan.paidCount) || 0));
  const remainingCount = total - paid;
  const regAmt = Number(plan.regularAmount) || 0;
  const lastAmt = (plan.lastAmount !== undefined && plan.lastAmount !== null && plan.lastAmount !== '')
    ? Number(plan.lastAmount)
    : regAmt;

  let remainingDebt = 0;
  let nextInstallmentAmount = 0;

  if (remainingCount > 0) {
    if (remainingCount === 1) {
      remainingDebt = lastAmt;
      nextInstallmentAmount = lastAmt;
    } else {
      remainingDebt = ((remainingCount - 1) * regAmt) + lastAmt;
      nextInstallmentAmount = regAmt;
    }
  }

  const paidTotalAmount = paid * regAmt;
  const grandContractTotal = ((total - 1) * regAmt) + lastAmt;

  return {
    total,
    paid,
    remainingCount,
    remainingDebt: Number(remainingDebt.toFixed(2)),
    nextInstallmentAmount: Number(nextInstallmentAmount.toFixed(2)),
    paidTotalAmount: Number(paidTotalAmount.toFixed(2)),
    grandContractTotal: Number(grandContractTotal.toFixed(2)),
    progressPct: Math.min(100, Math.round((paid / total) * 100))
  };
}

function getCurrentMonthDueInstallments() {
  const now = new Date();
  const ymPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return installments
    .map(p => ({ plan: p, metrics: calcInstallmentMetrics(p) }))
    .filter(x => x.metrics.remainingCount > 0 && String(x.plan.nextDueDate || '').startsWith(ymPrefix));
}

const THAI_WEEKDAY_NAMES = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];

function parseLocalDate(dateStr) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

function getRecurringFrequency(bill) {
  const f = String(bill?.frequency || 'monthly').toLowerCase();
  return (f === 'daily' || f === 'weekly' || f === 'monthly') ? f : 'monthly';
}

function getRecurringFrequencyLabel(freq) {
  if (freq === 'daily') return 'รายวัน';
  if (freq === 'weekly') return 'รายสัปดาห์';
  return 'รายเดือน';
}

function getRecurringScheduleText(bill) {
  const freq = getRecurringFrequency(bill);
  if (freq === 'daily') return 'ทุกวัน';
  if (freq === 'weekly') {
    const wd = Number(bill.weekday);
    const dayName = THAI_WEEKDAY_NAMES[(wd >= 0 && wd <= 6) ? wd : 1];
    return `ทุก${dayName}`;
  }
  return `ทุกวันที่ ${Number(bill.dueDay) || 1}`;
}

function computeNextDueDateForFrequency(freq, dueDay = 1, weekday = 1, baseDate = new Date()) {
  const base = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 12, 0, 0);
  if (freq === 'daily') {
    base.setDate(base.getDate() + 1);
    return localDateKey(base);
  }
  if (freq === 'weekly') {
    const targetWd = (Number(weekday) >= 0 && Number(weekday) <= 6) ? Number(weekday) : 1;
    let diff = (targetWd - base.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    base.setDate(base.getDate() + diff);
    return localDateKey(base);
  }
  const day = Math.min(Math.max(1, Number(dueDay) || 1), 31);
  let y = base.getFullYear();
  let m = base.getMonth();
  let maxDay = new Date(y, m + 1, 0).getDate();
  let cand = new Date(y, m, Math.min(day, maxDay), 12, 0, 0);
  if (cand <= base) {
    m += 1;
    maxDay = new Date(y, m + 1, 0).getDate();
    cand = new Date(y, m, Math.min(day, maxDay), 12, 0, 0);
  }
  return localDateKey(cand);
}

function advanceRecurringNextDueDate(bill) {
  const freq = getRecurringFrequency(bill);
  const currentDue = parseLocalDate(bill.nextDueDate) || new Date();
  if (freq === 'daily') {
    currentDue.setDate(currentDue.getDate() + 1);
    return localDateKey(currentDue);
  }
  if (freq === 'weekly') {
    const targetWd = (Number(bill.weekday) >= 0 && Number(bill.weekday) <= 6) ? Number(bill.weekday) : currentDue.getDay();
    let diff = (targetWd - currentDue.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    currentDue.setDate(currentDue.getDate() + diff);
    return localDateKey(currentDue);
  }
  return advanceDateOneMonth(bill.nextDueDate, bill.dueDay);
}

function calcRecurringRemainingInfo(bill, refDate = new Date()) {
  const freq = getRecurringFrequency(bill);
  const amt = Number(bill.amount) || 0;
  const y = refDate.getFullYear();
  const m = refDate.getMonth();
  const monthStart = new Date(y, m, 1, 12, 0, 0);
  const monthEnd = new Date(y, m + 1, 0, 12, 0, 0);
  const ymPrefix = `${y}-${String(m + 1).padStart(2, '0')}`;
  const dueStr = String(bill.nextDueDate || '');
  const dueDate = parseLocalDate(dueStr);

  if (freq === 'daily') {
    let start = dueDate && dueDate > monthStart ? dueDate : monthStart;
    if (start > monthEnd) return { count: 0, totalAmount: 0 };
    const diffDays = Math.floor((monthEnd - start) / 86400000) + 1;
    const count = Math.max(0, diffDays);
    return { count, totalAmount: Number((count * amt).toFixed(2)) };
  }

  if (freq === 'weekly') {
    const targetWd = (Number(bill.weekday) >= 0 && Number(bill.weekday) <= 6)
      ? Number(bill.weekday)
      : (dueDate ? dueDate.getDay() : 1);
    let cursor = dueDate && dueDate > monthStart ? new Date(dueDate) : new Date(monthStart);
    if (cursor > monthEnd) return { count: 0, totalAmount: 0 };
    const shift = (targetWd - cursor.getDay() + 7) % 7;
    cursor.setDate(cursor.getDate() + shift);
    let count = 0;
    while (cursor <= monthEnd) {
      count++;
      cursor.setDate(cursor.getDate() + 7);
    }
    return { count, totalAmount: Number((count * amt).toFixed(2)) };
  }

  const isDue = dueStr !== '' && dueStr.slice(0, 7) <= ymPrefix;
  return { count: isDue ? 1 : 0, totalAmount: isDue ? Number(amt.toFixed(2)) : 0 };
}

function getCurrentMonthDueRecurringBills() {
  const now = new Date();
  return recurringBills
    .map(b => {
      const info = calcRecurringRemainingInfo(b, now);
      return { bill: b, remainingCount: info.count, remainingAmount: info.totalAmount };
    })
    .filter(x => x.remainingCount > 0);
}

function advanceDateOneMonth(dateStr, dueDay) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  const base = m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : new Date();
  base.setMonth(base.getMonth() + 1);
  const maxDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(Math.max(1, Number(dueDay) || 1), maxDay);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

async function payNextInstallment(planId) {
  const plan = installments.find(p => p.id === planId);
  if (!plan) return;
  const m = calcInstallmentMetrics(plan);
  if (m.remainingCount <= 0) return showToast('รายการนี้ผ่อนครบทุกงวดแล้วค่ะ!', 'success');

  const nextNo = m.paid + 1;
  const amt = m.nextInstallmentAmount;

  let selectedAccId = '';
  if (accounts.length > 1) {
    selectedAccId = await appSelectAccountPrompt(
      `ชำระค่างวด “${plan.name}”
งวดที่ ${nextNo}/${m.total} จำนวน ${fmtMoney(amt)} บาท`,
      'ยืนยันชำระค่างวดผ่อน'
    );
    if (!selectedAccId) return;
  } else {
    const targetAcc = accounts[0];
    const accName = targetAcc ? targetAcc.name : 'บัญชีหลัก';
    const ok = await appConfirm(`ยืนยันชำระค่างวด “${plan.name}”
งวดที่ ${nextNo}/${m.total} จำนวน ${fmtMoney(amt)} บาท
ตัดจากบัญชี: ${accName}`, 'ยืนยันชำระค่างวดผ่อน');
    if (!ok) return;
    selectedAccId = targetAcc ? targetAcc.id : '';
  }

  const todayStr = localDateKey(new Date());
  transactions.push({
    id: 'tx-' + Date.now(),
    date: todayStr,
    time: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
    type: 'รายจ่าย',
    category: 'ผ่อนของ/หนี้สิน',
    accountId: selectedAccId,
    amount: amt,
    note: `ค่างวด ${plan.name} (งวดที่ ${nextNo}/${m.total})`
  });
  saveTransactions();

  plan.paidCount = nextNo;
  if (plan.paidCount < m.total) {
    plan.nextDueDate = advanceDateOneMonth(plan.nextDueDate, plan.dueDay);
  }
  saveInstallments();

  refreshEverything();
  showToast(`ชำระงวดที่ ${nextNo}/${m.total} (${fmtMoney(amt)} ฿) เรียบร้อยค่ะ`, 'success');
}

async function payRecurringBill(billId) {
  const bill = recurringBills.find(b => b.id === billId);
  if (!bill) return;

  const amt = Number(bill.amount) || 0;
  const investNames = (categoryGroups.investment || []).map(g => normalizeTerm(g.name));
  const isInvestBill = bill.txType === 'ลงทุน'
    || investNames.includes(normalizeTerm(bill.category))
    || /dca|s&p|กองทุน|ลงทุน/i.test(`${bill.name} ${bill.category}`);

  const txType = isInvestBill ? 'ลงทุน' : 'รายจ่าย';
  const actionLabel = txType === 'ลงทุน' ? 'ตัดเงินลงทุน DCA' : 'ชำระบิลประจำ';

  const todayStr = localDateKey(new Date());
  const dueStr = String(bill.nextDueDate || '');
  const isAdvanceNextMonth = dueStr.slice(0, 7) > todayStr.slice(0, 7);
  const advanceHint = isAdvanceNextMonth
    ? `
(จ่ายล่วงหน้ารอบ ${formatThaiDate(dueStr)} — หักยอดเงินสดวันนี้ทันที)`
    : '';

  let selectedAccId = '';
  if (accounts.length > 1) {
    selectedAccId = await appSelectAccountPrompt(
      `${actionLabel} “${bill.name}”
จำนวน ${fmtMoney(amt)} บาท${advanceHint}`,
      `ยืนยัน${actionLabel}`
    );
    if (!selectedAccId) return;
  } else {
    const targetAcc = accounts[0];
    const accName = targetAcc ? targetAcc.name : 'บัญชีหลัก';
    const ok = await appConfirm(`ยืนยัน${actionLabel} “${bill.name}”
จำนวน ${fmtMoney(amt)} บาท
ตัดจากบัญชี: ${accName}${advanceHint}`, `ยืนยัน${actionLabel}`);
    if (!ok) return;
    selectedAccId = targetAcc ? targetAcc.id : '';
  }

  transactions.push({
    id: 'tx-' + Date.now(),
    date: todayStr,
    time: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
    type: txType,
    category: bill.category || (txType === 'ลงทุน' ? 'กองทุนดัชนีหุ้น' : 'ของใช้/อื่นๆ'),
    accountId: selectedAccId,
    amount: Number(amt.toFixed(2)),
    note: `${bill.name} (รอบวันที่ ${formatThaiDate(bill.nextDueDate)})`
  });
  saveTransactions();

  bill.lastPaidDate = todayStr;
  bill.nextDueDate = advanceRecurringNextDueDate(bill);
  saveRecurringBills();

  refreshEverything();
  showToast(`บันทึก${actionLabel} (${fmtMoney(amt)} ฿) เรียบร้อยค่ะ`, 'success');
}

// ============================================================================
// 5. Account & Portfolio Balance Calculations
// ============================================================================
function txFingerprint(t) {
  return `${t.id || ''}|${t.date || ''}|${t.type || ''}|${t.category || ''}|${Number(t.amount) || 0}|${t.note || ''}`;
}

function accountBalance(acc) {
  const hiddenSet = new Set(Array.isArray(acc.hiddenTxKeys) ? acc.hiddenTxKeys : []);
  let bal = Number(acc.opening) || 0;
  transactions.forEach(t => {
    if (hiddenSet.has(txFingerprint(t))) return;
    const v = Number(t.amount) || 0;
    if (t.type === 'โอน') {
      if (t.fromAccountId === acc.id) bal -= v;
      if (t.toAccountId === acc.id) bal += v;
    } else if (t.accountId === acc.id) {
      if (t.type === 'รายรับ') bal += v;
      else if (t.type === 'รายจ่าย' || t.type === 'ลงทุน') bal -= v;
    }
  });
  return Number(bal.toFixed(2));
}

function totalLiquidCashBalance() {
  return Number(accounts.reduce((s, a) => s + accountBalance(a), 0).toFixed(2));
}

function getInvestmentGroupBalance(groupName) {
  const st = investState[groupName] || { base: 0, hiddenKeys: [] };
  const hiddenSet = new Set(Array.isArray(st.hiddenKeys) ? st.hiddenKeys : []);
  const txSum = transactions
    .filter(t => t.type === 'ลงทุน' && t.category === groupName && !hiddenSet.has(txFingerprint(t)))
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  return Number(((Number(st.base) || 0) + txSum).toFixed(2));
}

function totalInvestmentPortfolio() {
  const groups = categoryGroups.investment || [];
  const allNames = new Set([
    ...groups.map(g => g.name),
    ...Object.keys(investState || {})
  ]);
  let sum = 0;
  allNames.forEach(name => {
    sum += getInvestmentGroupBalance(name);
  });
  return Number(sum.toFixed(2));
}

// ============================================================================
// 6. Voice Recognition (Thai Date, Amount & Category Extraction)
// ============================================================================
function normalizeTerm(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('th-TH');
}

function parseSpokenDate(spoken) {
  const text = String(spoken || '').toLocaleLowerCase('th-TH');
  const now = new Date();
  let target = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (text.includes('เมื่อวาน')) target.setDate(target.getDate() - 1);
  else if (text.includes('พรุ่งนี้')) target.setDate(target.getDate() + 1);
  else {
    const months = {
      'มกราคม': 0, 'มกรา': 0, 'ม.ค.': 0, 'ม.ค': 0,
      'กุมภาพันธ์': 1, 'กุมภา': 1, 'ก.พ.': 1, 'ก.พ': 1,
      'มีนาคม': 2, 'มีนา': 2, 'มี.ค.': 2, 'มี.ค': 2,
      'เมษายน': 3, 'เมษา': 3, 'เม.ย.': 3, 'เม.ย': 3,
      'พฤษภาคม': 4, 'พฤษภา': 4, 'พ.ค.': 4, 'พ.ค': 4,
      'มิถุนายน': 5, 'มิถุนา': 5, 'มิ.ย.': 5, 'มิ.ย': 5,
      'กรกฎาคม': 6, 'กรกฎา': 6, 'ก.ค.': 6, 'ก.ค': 6,
      'สิงหาคม': 7, 'สิงหา': 7, 'ส.ค.': 7, 'ส.ค': 7,
      'กันยายน': 8, 'กันยา': 8, 'ก.ย.': 8, 'ก.ย': 8,
      'ตุลาคม': 9, 'ตุลา': 9, 'ต.ค.': 9, 'ต.ค': 9,
      'พฤศจิกายน': 10, 'พฤศจิกา': 10, 'พ.ย.': 10, 'พ.ย': 10,
      'ธันวาคม': 11, 'ธันวา': 11, 'ธ.ค.': 11, 'ธ.ค': 11
    };
    const monthNames = Object.keys(months).sort((a, b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const monthMatch = text.match(new RegExp('(\\d{1,2})\\s*(' + monthNames + ')(?:\\s*(\\d{2,4}))?'));
    if (monthMatch) {
      const day = Number(monthMatch[1]);
      const month = months[monthMatch[2]];
      let year = monthMatch[3] ? Number(monthMatch[3]) : now.getFullYear();
      if (year > 2400) year -= 543;
      else if (year < 100) year += 2000;
      const cand = new Date(year, month, day);
      if (cand.getFullYear() === year && cand.getMonth() === month && cand.getDate() === day) target = cand;
    } else {
      const numMatch = text.match(/(?:วันที่\s*)?(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?/);
      if (numMatch) {
        const day = Number(numMatch[1]), month = Number(numMatch[2]) - 1;
        let year = numMatch[3] ? Number(numMatch[3]) : now.getFullYear();
        if (year > 2400) year -= 543;
        else if (year < 100) year += 2000;
        const cand = new Date(year, month, day);
        if (cand.getFullYear() === year && cand.getMonth() === month && cand.getDate() === day) target = cand;
      }
    }
  }
  return localDateKey(target);
}

function extractSpokenAmount(spoken) {
  const withoutDate = String(spoken || '')
    .replace(/\d{1,2}\s*(?:มกราคม|มกรา|ม\.ค\.?|กุมภาพันธ์|กุมภา|ก\.พ\.?|มีนาคม|มีนา|มี\.ค\.?|เมษายน|เมษา|เม\.ย\.?|พฤษภาคม|พฤษภา|พ\.ค\.?|มิถุนายน|มิถุนา|มิ\.ย\.?|กรกฎาคม|กรกฎา|ก\.ค\.?|สิงหาคม|สิงหา|ส\.ค\.?|กันยายน|กันยา|ก\.ย\.?|ตุลาคม|ตุลา|ต\.ค\.?|พฤศจิกายน|พฤศจิกา|พ\.ย\.?|ธันวาคม|ธันวา|ธ\.ค\.?)(?:\s*\d{2,4})?/gi, ' ')
    .replace(/(?:วันที่\s*)?\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?/g, ' ')
    .replace(/[,，]/g, '');

  const baht = withoutDate.match(/(\d+(?:\s+\d{3})*(?:\.\d+)?)\s*บาท/);
  if (baht) return baht[1].replace(/\s+/g, '');
  const matches = [...withoutDate.matchAll(/\d+(?:\s+\d{3})*(?:\.\d+)?/g)];
  return matches.length ? matches[matches.length - 1][0].replace(/\s+/g, '') : '';
}

function processSpokenCommand(spoken) {
  const text = String(spoken || '').toLocaleLowerCase('th-TH');
  const amount = extractSpokenAmount(spoken);
  const date = parseSpokenDate(spoken);

  if (/(โอนเข้าบัญชี|โอนเงินเข้า|โอนออกจากบัญชี|โอนเงินออก|ย้ายเงินไป|ย้ายเงินเข้ากระเป๋า|โอนจากบัญชี|โอนระหว่างบัญชี)/.test(text)) {
    openTransferEditor();
    document.getElementById('transferNote').value = spoken;
    if (amount) document.getElementById('transferAmount').value = amount;
    document.getElementById('transferDate').value = date;
    return;
  }

  const matches = [];
  Object.entries(categoryGroups).forEach(([group, cats]) => {
    (cats || []).forEach(cat => {
      (cat.keywords || []).forEach(kw => {
        const term = normalizeTerm(kw);
        if (term && text.includes(term)) matches.push({ group, category: cat.name, length: term.length });
      });
    });
  });
  matches.sort((a, b) => b.length - a.length);
  const best = matches[0];

  if (best && best.group === 'investment') {
    switchTab('invest');
    refreshInvestmentSelect(best.category);
    document.getElementById('investNote').value = spoken;
    if (amount) document.getElementById('investAmount').value = amount;
    document.getElementById('investDate').value = date;
    return;
  }

  switchTab('calc');
  document.getElementById('note').value = spoken;
  updateNoteClearBtn();
  document.getElementById('txDate').value = date;
  if (amount) {
    expression = amount;
    document.getElementById('display').textContent = Number(amount).toLocaleString('th-TH');
  }
  if (best) {
    const mappedType = best.group === 'income' ? 'รายรับ' : 'รายจ่าย';
    setType(mappedType);
    refreshCategorySelect(best.category);
  } else if (/(รับเงิน|รายรับ|เงินเข้า|ได้เงิน|โบนัส)/.test(text)) {
    setType('รายรับ');
  } else {
    setType('รายจ่าย');
  }
  showToast('แปลงเสียงลงฟอร์มแล้ว ตรวจสอบและกดบันทึกได้เลยค่ะ', 'info');
}

function startVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    appAlert('เบราว์เซอร์หรืออุปกรณ์นี้ไม่รองรับการสั่งงานด้วยเสียงค่ะ แนะนำเปิดผ่าน Google Chrome บน Android นะคะ', 'ไม่รองรับคำสั่งเสียง');
    return;
  }
  const rec = new SR();
  rec.lang = 'th-TH';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  const mic = document.getElementById('micBtn');
  rec.onstart = () => mic && mic.classList.add('listening');
  rec.onend = () => mic && mic.classList.remove('listening');
  rec.onerror = () => showToast('รับเสียงไม่สำเร็จ ลองกดไมค์พูดอีกครั้งนะคะ', 'error');
  rec.onresult = e => processSpokenCommand(e.results[0][0].transcript);
  rec.start();
}

// ============================================================================
// 7. Calculator & Entry Controls
// ============================================================================
function setType(type) {
  currentType = type;
  document.getElementById('btnExp').className = type === 'รายจ่าย' ? 'type-btn active-exp' : 'type-btn';
  document.getElementById('btnInc').className = type === 'รายรับ' ? 'type-btn active-inc' : 'type-btn';
  document.getElementById('display').style.color = type === 'รายจ่าย' ? '#ff7184' : '#4ade80';
  activeQuickShortcutGroup = type === 'รายรับ' ? 'income' : 'expense';
  refreshCategorySelect();
  renderQuickShortcutBar();
}

function press(val) {
  expression += val;
  document.getElementById('display').innerText = expression;
}

function backspace() {
  expression = expression.slice(0, -1);
  document.getElementById('display').innerText = expression || '0';
}

function clearAll() {
  expression = '';
  document.getElementById('expr').innerText = '';
  document.getElementById('display').innerText = '0';
}

function calc() {
  try {
    if (!expression) return 0;
    if (!/^[0-9+\-*/().\s]+$/.test(expression)) throw new Error('invalid');
    const result = Function('"use strict";return (' + expression + ')')();
    if (!Number.isFinite(result)) throw new Error('invalid');
    document.getElementById('expr').innerText = expression + ' =';
    expression = String(Number(result.toFixed(2)));
    document.getElementById('display').innerText = expression;
    return Number(expression);
  } catch (_) {
    showToast('รูปแบบตัวเลขไม่ถูกต้องค่ะ', 'error');
    return null;
  }
}

function updateNoteClearBtn() {
  const input = document.getElementById('note');
  const btn = document.getElementById('noteClearBtn');
  if (!input || !btn) return;
  btn.style.display = input.value.length > 0 ? 'inline-flex' : 'none';
}

function clearNoteField() {
  const input = document.getElementById('note');
  if (!input) return;
  input.value = '';
  updateNoteClearBtn();
  input.focus();
}

function addItem() {
  if (!accounts.length) {
    appAlert('ยังไม่มีบัญชีเงินสดหรือธนาคาร กรุณาเพิ่มบัญชีก่อนบันทึกรายการค่ะ', 'ยังไม่มีบัญชี');
    switchTab('assets');
    return;
  }
  const amount = calc();
  if (!amount || amount <= 0) {
    showToast('กรุณากดจำนวนเงินก่อนบันทึกค่ะ', 'error');
    return;
  }
  const dateVal = document.getElementById('txDate').value || localDateKey(new Date());
  const tx = {
    id: 'tx-' + Date.now(),
    date: dateVal,
    time: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
    type: currentType,
    category: document.getElementById('category').value,
    accountId: document.getElementById('txAccount').value,
    note: document.getElementById('note').value.trim(),
    amount: Number(amount.toFixed(2))
  };
  transactions.push(tx);
  saveTransactions();

  document.getElementById('note').value = '';
  updateNoteClearBtn();
  clearAll();
  refreshEverything();
  showToast(`บันทึก${tx.type} ${fmtMoney(tx.amount)} ฿ แล้วค่ะ`, 'success');
}

async function deleteTransaction(id) {
  const tx = transactions.find(t => t.id === id);
  if (!tx) return;
  const ok = await appConfirm(`ต้องการลบรายการ “${tx.category} (${fmtMoney(tx.amount)} ฿)” ใช่ไหมคะ?
ยอดเงินในบัญชี/พอร์ตจะปรับคืนให้อัตโนมัติค่ะ`, 'ลบรายการบันทึก', true);
  if (!ok) return;
  transactions = transactions.filter(t => t.id !== id);
  saveTransactions();
  refreshEverything();
  if (document.getElementById('allHistoryModal')?.style.display === 'flex') {
    renderAllHistoryModal();
  }
  showToast('ลบรายการเรียบร้อยแล้วค่ะ', 'info');
}

function addInvestment() {
  if (!accounts.length) {
    appAlert('ยังไม่มีบัญชีเงินสดสำหรับตัดเงินลงทุน กรุณาเพิ่มบัญชีก่อนค่ะ', 'ยังไม่มีบัญชี');
    return;
  }
  const amount = Number(document.getElementById('investAmount').value);
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast('กรุณาระบุจำนวนเงินลงทุนให้ถูกต้องค่ะ', 'error');
    return;
  }
  const assetName = document.getElementById('investAsset').value;
  const fromAccId = document.getElementById('investAccount').value;
  const dateVal = document.getElementById('investDate').value || localDateKey(new Date());
  const noteVal = document.getElementById('investNote').value.trim() || `ออมลงทุน ${assetName}`;

  transactions.push({
    id: 'tx-' + Date.now(),
    date: dateVal,
    time: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
    type: 'ลงทุน',
    category: assetName,
    accountId: fromAccId,
    note: noteVal,
    amount: Number(amount.toFixed(2))
  });
  saveTransactions();

  document.getElementById('investAmount').value = '';
  document.getElementById('investNote').value = '';
  refreshEverything();
  showToast(`ลงทุน ${assetName} ${fmtMoney(amount)} ฿ เรียบร้อยค่ะ`, 'success');
}

// ============================================================================
// 7B. History Manager: Add Past / Edit / Delete Transactions
// ============================================================================
function buildTransactionCardHTML(t) {
  const isInc = t.type === 'รายรับ';
  const isTrans = t.type === 'โอน';
  const isInv = t.type === 'ลงทุน';
  const color = isInc ? '#4ade80' : isTrans ? '#38bdf8' : isInv ? '#c4a5ff' : '#ff7184';
  const sign = isInc ? '+' : isTrans ? '⇄' : '−';
  const accName = isTrans
    ? `${accountLabel(t.fromAccountId)} → ${accountLabel(t.toAccountId)}`
    : accountLabel(t.accountId);
  const escId = escapeHTML(t.id).replace(/'/g, "\\'");
  return `<div class="item-card history">
    <div class="item-left">
      <span class="item-cat">${escapeHTML(t.category)} <span class="date-small">(${escapeHTML(formatThaiDate(t.date))})</span></span>
      <span class="item-note">${escapeHTML(accName)}${t.note ? ' · ' + escapeHTML(t.note) : ''}</span>
    </div>
    <div class="item-right">
      <span style="color:${color};font-weight:800;margin-right:2px">${sign}${fmtMoney(t.amount)}</span>
      <button type="button" class="edit-btn" onclick="openTransactionEditor('${escId}')" title="แก้ไขรายการ">✎</button>
      <button type="button" class="del-btn" onclick="deleteTransaction('${escId}')" title="ลบรายการ">✕</button>
    </div>
  </div>`;
}

function openAllHistoryModal() {
  const modal = document.getElementById('allHistoryModal');
  if (!modal) return;
  document.getElementById('histSearchInput').value = '';
  document.getElementById('histTypeFilter').value = 'ALL';
  document.getElementById('histMonthFilter').value = '';
  renderAllHistoryModal();
  modal.style.display = 'flex';
}

function closeAllHistoryModal() {
  const modal = document.getElementById('allHistoryModal');
  if (modal) modal.style.display = 'none';
}

function renderAllHistoryModal() {
  const q = normalizeTerm(document.getElementById('histSearchInput')?.value || '');
  const typeFilter = document.getElementById('histTypeFilter')?.value || 'ALL';
  const monthFilter = document.getElementById('histMonthFilter')?.value || '';

  const filtered = [...transactions]
    .filter(t => {
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
      if (monthFilter && !String(t.date || '').startsWith(monthFilter)) return false;
      if (q) {
        const hay = normalizeTerm(`${t.category} ${t.note || ''} ${t.amount} ${t.date}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));

  const countEl = document.getElementById('allHistoryFilteredCount');
  if (countEl) countEl.textContent = filtered.length;

  const incSum = filtered.filter(t => t.type === 'รายรับ').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const expSum = filtered.filter(t => t.type === 'รายจ่าย' || t.type === 'ลงทุน').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const stripEl = document.getElementById('allHistorySummaryStrip');
  if (stripEl) {
    stripEl.innerHTML = `
      <span>พบ <strong>${filtered.length}</strong> รายการ</span>
      <span>รับ <strong style="color:#4ade80">+${fmtMoney(incSum)}</strong> · จ่าย/ลงทุน <strong style="color:#ff7184">−${fmtMoney(expSum)}</strong> ฿</span>
    `;
  }

  const listEl = document.getElementById('allHistoryList');
  if (!listEl) return;
  if (!filtered.length) {
    listEl.innerHTML = '<div class="empty-msg">ไม่พบรายการที่ตรงกับเงื่อนไขค่ะ กด "+ เพิ่มรายการ" ด้านบนเพื่อบันทึกรายการย้อนหลังได้นะคะ</div>';
    return;
  }
  listEl.innerHTML = filtered.map(t => buildTransactionCardHTML(t)).join('');
}

function onTxEditTypeChange(preferredCategory = '') {
  const typeVal = document.getElementById('txEditType').value;
  const catSelect = document.getElementById('txEditCategory');
  const singleWrap = document.getElementById('txEditSingleAccWrap');
  const transferWrap = document.getElementById('txEditTransferAccWrap');
  const singleLabel = document.getElementById('txEditAccountLabel');

  let grpKey = 'expense';
  if (typeVal === 'รายรับ') grpKey = 'income';
  else if (typeVal === 'โอน') grpKey = 'transfer';
  else if (typeVal === 'ลงทุน') grpKey = 'investment';

  const list = categoryGroups[grpKey] || [];
  catSelect.innerHTML = list.map(c => `<option value="${escapeHTML(c.name)}">${escapeHTML(c.name)}</option>`).join('');
  if (preferredCategory) {
    if (!list.some(c => c.name === preferredCategory)) {
      catSelect.innerHTML += `<option value="${escapeHTML(preferredCategory)}">${escapeHTML(preferredCategory)}</option>`;
    }
    catSelect.value = preferredCategory;
  }

  if (typeVal === 'โอน') {
    singleWrap.style.display = 'none';
    transferWrap.style.display = 'block';
  } else {
    singleWrap.style.display = 'block';
    transferWrap.style.display = 'none';
    singleLabel.textContent = typeVal === 'ลงทุน' ? 'ตัดเงินจากบัญชี' : 'บัญชี / กระเป๋าเงิน';
  }
}

function openTransactionEditor(id = '', presetDate = '') {
  fillAccountSelects();
  const tx = id ? transactions.find(t => t.id === id) : null;
  document.getElementById('txEditorTitle').textContent = tx ? 'แก้ไขรายการบันทึก' : 'เพิ่มรายการย้อนหลัง';
  document.getElementById('txEditId').value = tx ? tx.id : '';

  const typeVal = tx ? (tx.type || 'รายจ่าย') : 'รายจ่าย';
  document.getElementById('txEditType').value = typeVal;
  document.getElementById('txEditAmount').value = tx ? tx.amount : '';
  document.getElementById('txEditDate').value = tx ? tx.date : (presetDate || localDateKey(new Date()));
  document.getElementById('txEditNote').value = tx ? (tx.note || '') : '';

  onTxEditTypeChange(tx ? tx.category : '');

  const defaultAccId = (accounts.find(a => a.id === 'acc-main-bank') || accounts[0])?.id || '';
  if (typeVal === 'โอน') {
    document.getElementById('txEditFromAccount').value = (tx && tx.fromAccountId) ? tx.fromAccountId : defaultAccId;
    const secondAcc = accounts.find(a => a.id !== document.getElementById('txEditFromAccount').value);
    document.getElementById('txEditToAccount').value = (tx && tx.toAccountId) ? tx.toAccountId : (secondAcc ? secondAcc.id : defaultAccId);
  } else {
    document.getElementById('txEditAccount').value = (tx && tx.accountId) ? tx.accountId : defaultAccId;
  }

  document.getElementById('txEditorModal').style.display = 'flex';
}

function closeTransactionEditor() {
  const modal = document.getElementById('txEditorModal');
  if (modal) modal.style.display = 'none';
}

function saveTransactionEdit() {
  const id = document.getElementById('txEditId').value;
  const type = document.getElementById('txEditType').value;
  const amount = Number(document.getElementById('txEditAmount').value);
  const date = document.getElementById('txEditDate').value || localDateKey(new Date());
  const category = document.getElementById('txEditCategory').value;
  const note = document.getElementById('txEditNote').value.trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    return showToast('กรุณาระบุจำนวนเงินให้ถูกต้องค่ะ', 'error');
  }

  let accountId = '';
  let fromAccountId = '';
  let toAccountId = '';

  if (type === 'โอน') {
    fromAccountId = document.getElementById('txEditFromAccount').value;
    toAccountId = document.getElementById('txEditToAccount').value;
    if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
      return showToast('กรุณาเลือกบัญชีต้นทางและปลายทางให้ต่างกันค่ะ', 'error');
    }
  } else {
    accountId = document.getElementById('txEditAccount').value;
    if (!accountId) return showToast('กรุณาเลือกบัญชีค่ะ', 'error');
  }

  const cleanAmount = Number(amount.toFixed(2));

  if (id) {
    const idx = transactions.findIndex(t => t.id === id);
    if (idx !== -1) {
      const oldTx = transactions[idx];
      const updated = {
        id: oldTx.id,
        date,
        time: oldTx.time || new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
        type,
        category,
        note,
        amount: cleanAmount
      };
      if (type === 'โอน') {
        updated.fromAccountId = fromAccountId;
        updated.toAccountId = toAccountId;
      } else {
        updated.accountId = accountId;
      }
      transactions[idx] = updated;
    }
  } else {
    const newTx = {
      id: 'tx-' + Date.now(),
      date,
      time: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
      type,
      category,
      note: note || (type === 'โอน' ? `${accountLabel(fromAccountId)} → ${accountLabel(toAccountId)}` : ''),
      amount: cleanAmount
    };
    if (type === 'โอน') {
      newTx.fromAccountId = fromAccountId;
      newTx.toAccountId = toAccountId;
    } else {
      newTx.accountId = accountId;
    }
    transactions.push(newTx);
  }

  saveTransactions();
  closeTransactionEditor();
  refreshEverything();
  if (document.getElementById('allHistoryModal')?.style.display === 'flex') {
    renderAllHistoryModal();
  }
  showToast('บันทึกรายการเรียบร้อยแล้วค่ะ', 'success');
}

// ============================================================================
// 7C. Dynamic AI Clipboard Summary Generator
// ============================================================================
function buildDynamicFinancialSummaryText() {
  const now = new Date();
  const ymPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const thaiNow = now.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
  const thaiMonth = now.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });

  const cashReady = totalLiquidCashBalance();
  const investTotal = totalInvestmentPortfolio();

  const accLines = accounts.length
    ? accounts.map(a => `  - ${a.name}: ${fmtMoney(accountBalance(a))} ฿`).join('\n')
    : '  - ไม่มีบัญชีเงินสด';

  const invGroups = categoryGroups.investment || [];
  const allInvNames = [...new Set([...invGroups.map(g => g.name), ...Object.keys(investState || {})])];
  const invLines = allInvNames.length
    ? allInvNames.map(name => `  - ${name}: ${fmtMoney(getInvestmentGroupBalance(name))} ฿`).join('\n')
    : '  - ยังไม่มีพอร์ตลงทุน';

  const dueInst = getCurrentMonthDueInstallments();
  const dueInstTotal = dueInst.reduce((s, x) => s + x.metrics.nextInstallmentAmount, 0);
  const totalRemainingDebt = installments.reduce((s, p) => s + calcInstallmentMetrics(p).remainingDebt, 0);

  const instLines = installments.length
    ? installments.map(p => {
        const m = calcInstallmentMetrics(p);
        const statusTxt = m.remainingCount === 0
          ? 'ผ่อนครบแล้ว'
          : `จ่ายแล้ว ${m.paid}/${m.total} งวด (เหลือ ${m.remainingCount} งวด) | งวดถัดไป ${fmtMoney(m.nextInstallmentAmount)} ฿ (${formatThaiDate(p.nextDueDate)}) | หนี้คงเหลือ ${fmtMoney(m.remainingDebt)} ฿`;
        return `  - ${p.name}: ${statusTxt}`;
      }).join('\n')
    : '  - ไม่มีรายการผ่อนชำระ';

  const dueRec = getCurrentMonthDueRecurringBills();
  const dueRecTotal = dueRec.reduce((s, x) => s + x.remainingAmount, 0);

  const recLines = recurringBills.length
    ? recurringBills.map(b => {
        const freq = getRecurringFrequency(b);
        const freqLabel = getRecurringFrequencyLabel(freq);
        const info = calcRecurringRemainingInfo(b, now);
        const statusTxt = info.count > 0
          ? `รอชำระในเดือนนี้ ${info.count} ครั้ง = ${fmtMoney(info.totalAmount)} ฿ (รอบถัดไป ${formatThaiDate(b.nextDueDate)})`
          : `จ่ายครบในเดือนนี้แล้ว (รอบถัดไป ${formatThaiDate(b.nextDueDate)})`;
        return `  - ${b.name} (${freqLabel} · ${getRecurringScheduleText(b)}) [หมวด: ${b.category} | ประเภท: ${b.txType || 'รายจ่าย'}]: ${fmtMoney(b.amount)} ฿/ครั้ง — ${statusTxt}`;
      }).join('\n')
    : '  - ไม่มีรายการจ่ายประจำ';

  let mInc = 0, mExp = 0;
  const expByCat = {};
  const incByCat = {};

  transactions.forEach(t => {
    if (String(t.date || '').startsWith(ymPrefix)) {
      const amt = Number(t.amount) || 0;
      const catName = t.category || 'ไม่ระบุหมวดหมู่';
      if (t.type === 'รายรับ') {
        mInc += amt;
        incByCat[catName] = (incByCat[catName] || 0) + amt;
      } else if (t.type === 'รายจ่าย' || t.type === 'ลงทุน') {
        mExp += amt;
        expByCat[catName] = (expByCat[catName] || 0) + amt;
      }
    }
  });

  const monthCashflowNet = Number((mInc - mExp).toFixed(2));
  const carryOverFromPrevMonth = Number((cashReady - monthCashflowNet).toFixed(2));
  const safeToSpend = cashReady - dueInstTotal - dueRecTotal - fixedMonthlyReserve;
  const netWorth = cashReady + investTotal - totalRemainingDebt;

  const expCatEntries = Object.entries(expByCat).sort((a, b) => b[1] - a[1]);
  const expCatLines = expCatEntries.length
    ? expCatEntries.map(([cat, val]) => {
        const pct = mExp > 0 ? ((val / mExp) * 100).toFixed(1) : '0.0';
        return `  - ${cat}: ${fmtMoney(val)} ฿ (${pct}%)`;
      }).join('\n')
    : '  - ยังไม่มีรายจ่ายในเดือนนี้';

  const incCatEntries = Object.entries(incByCat).sort((a, b) => b[1] - a[1]);
  const incCatLines = incCatEntries.length
    ? incCatEntries.map(([cat, val]) => `  - ${cat}: +${fmtMoney(val)} ฿`).join('\n')
    : '  - ยังไม่มีรายรับในเดือนนี้';

  const recentTxs = [...transactions]
    .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')))
    .slice(0, 10);

  const recentLines = recentTxs.length
    ? recentTxs.map(t => {
        const sign = t.type === 'รายรับ' ? '+' : t.type === 'โอน' ? '⇄' : '−';
        const notePart = t.note ? ` (${t.note})` : '';
        return `  - [${t.date}] ${t.type} | ${t.category}: ${sign}${fmtMoney(t.amount)} ฿${notePart}`;
      }).join('\n')
    : '  - ยังไม่มีประวัติรายการบันทึก';

  const reserveLine = fixedMonthlyReserve > 0
    ? `• เงินกันสำรองฉุกเฉินเพิ่มเติม/เดือน: ${fmtMoney(fixedMonthlyReserve)} ฿\n`
    : '';

  return [
    `📊 สรุปข้อมูลการเงินส่วนตัว (อัปเดต ณ วันที่ ${thaiNow})`,
    `========================================`,
    `1. สถานะทรัพย์สินและหนี้สินปัจจุบัน`,
    `• เงินสดพร้อมใช้รวม: ${fmtMoney(cashReady)} ฿`,
    accLines,
    `• เงินลงทุนทั้งหมด: ${fmtMoney(investTotal)} ฿`,
    invLines,
    `• หนี้ผ่อนคงเหลือสุทธิทั้งหมด: ${fmtMoney(totalRemainingDebt)} ฿`,
    `• ความมั่งคั่งสุทธิ (ทรัพย์สิน − หนี้สิน): ${fmtMoney(netWorth)} ฿`,
    ``,
    `2. สภาพคล่องและเงินเหลือใช้จริงเดือนนี้ (${thaiMonth})`,
    `• เงินเหลือใช้จริง (Safe-to-Spend): ${fmtMoney(safeToSpend)} ฿`,
    `  (คำนวณจาก: เงินสด ${fmtMoney(cashReady)} − งวดผ่อนรอชำระ ${fmtMoney(dueInstTotal)} − บิลรอชำระ ${fmtMoney(dueRecTotal)}${fixedMonthlyReserve > 0 ? ' − กันสำรอง ' + fmtMoney(fixedMonthlyReserve) : ''})`,
    reserveLine ? reserveLine.trimEnd() : null,
    `• เงินยกยอดจากเดือนก่อน: ${carryOverFromPrevMonth >= 0 ? '+' : ''}${fmtMoney(carryOverFromPrevMonth)} ฿`,
    `• รายรับเดือนนี้: +${fmtMoney(mInc)} ฿`,
    `• รายจ่าย/ลงทุนเดือนนี้: -${fmtMoney(mExp)} ฿`,
    `• กระแสเงินสดสุทธิเฉพาะเดือนนี้: ${monthCashflowNet >= 0 ? '+' : ''}${fmtMoney(monthCashflowNet)} ฿`,
    ``,
    `3. งวดผ่อนรอชำระ & สัญญาผ่อนทั้งหมด (ยอดรอชำระรอบนี้: ${fmtMoney(dueInstTotal)} ฿)`,
    instLines,
    ``,
    `4. บิลรอชำระ & รายการจ่ายประจำ (ยอดรอชำระในเดือนนี้: ${fmtMoney(dueRecTotal)} ฿)`,
    recLines,
    ``,
    `5. รายรับเดือนนี้แยกตามหมวดหมู่`,
    incCatLines,
    ``,
    `6. รายจ่ายและลงทุนเดือนนี้แยกตามหมวดหมู่`,
    expCatLines,
    ``,
    `7. รายการเคลื่อนไหวล่าสุด (สูงสุด 10 รายการ)`,
    recentLines,
    `========================================`,
    `คำถามของฉัน:`
  ].filter(line => line !== null).join('\n');
}

async function copyFinancialSummaryForAI() {
  const summaryText = buildDynamicFinancialSummaryText();
  const btn = document.getElementById('copyAiSummaryBtn');

  let copied = false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(summaryText);
      copied = true;
    } catch (_) {}
  }
  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = summaryText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (_) {}
  }

  if (copied) {
    showToast('คัดลอกสรุปลงคลิปบอร์ดแล้ว นำไปวางในแอป AI ได้เลยค่ะ', 'success');
    if (btn) {
      const orig = '📋 สรุปข้อมูลทั้งหมดลงคลิปบอร์ด (สำหรับคุยกับ AI)';
      btn.textContent = '✓ คัดลอกสรุปข้อมูลลงคลิปบอร์ดแล้ว!';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('copied');
      }, 2600);
    }
  } else {
    showToast('คัดลอกไม่สำเร็จ ลองกดอีกครั้งนะคะ', 'error');
  }
}

// ============================================================================
// 8. Rendering: History, Due Alerts, Dashboard, Assets, Calendar
// ============================================================================
function renderDueAlerts() {
  const now = new Date();
  const dayOfMonth = now.getDate();
  const dueInst = getCurrentMonthDueInstallments();
  const dueRec = getCurrentMonthDueRecurringBills();

  const totalInstAmt = dueInst.reduce((s, x) => s + x.metrics.nextInstallmentAmount, 0);
  const totalRecAmt = dueRec.reduce((s, x) => s + x.remainingAmount, 0);
  const combinedCount = dueInst.length + dueRec.length;
  const combinedTotal = totalInstAmt + totalRecAmt;

  const banners = [document.getElementById('dueAlertBanner'), document.getElementById('summaryDueBanner')];
  banners.forEach(el => {
    if (!el) return;
    if (combinedCount === 0) {
      el.style.display = 'none';
      return;
    }
    const isUrgent = (dueInst.length > 0 && dayOfMonth >= 25 && dayOfMonth <= 31) || (dueRec.length > 0 && dayOfMonth <= 5);
    el.style.display = 'flex';
    el.className = isUrgent ? 'due-banner urgent' : 'due-banner';

    const parts = [];
    if (dueInst.length > 0) parts.push(`งวดผ่อนรอชำระ ${dueInst.length} รายการ`);
    if (dueRec.length > 0) parts.push(`บิลรอชำระ ${dueRec.length} รายการ`);
    const label = `📅 ค้างชำระเดือนนี้ (${parts.join(' + ')})`;
    el.innerHTML = `<span>${label}</span><strong>${fmtMoney(combinedTotal)} ฿ ›</strong>`;
  });
}

function renderRecentHistory() {
  const list = document.getElementById('historyList');
  const countEl = document.getElementById('txTotalCount');
  if (countEl) countEl.textContent = transactions.length;
  if (!list) return;

  const sorted = [...transactions].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).slice(0, uiPreferences.recentCount);
  if (!sorted.length) {
    list.innerHTML = '<div class="empty-msg">ยังไม่มีรายการบันทึก ลองกดตัวเลขหรือกดไมค์พูดได้เลยค่ะ</div>';
    return;
  }

  list.innerHTML = sorted.map(t => buildTransactionCardHTML(t)).join('');
}

function renderSummary() {
  const now = new Date();
  const ymPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let mInc = 0, mExp = 0;
  const catTotals = {};

  transactions.forEach(t => {
    if (String(t.date || '').startsWith(ymPrefix)) {
      const amt = Number(t.amount) || 0;
      if (t.type === 'รายรับ') {
        mInc += amt;
      } else if (t.type === 'รายจ่าย' || t.type === 'ลงทุน') {
        mExp += amt;
        catTotals[t.category] = (catTotals[t.category] || 0) + amt;
      }
    }
  });

  const cashReady = totalLiquidCashBalance();
  const totalInvestVal = totalInvestmentPortfolio();
  const dueThisMonth = getCurrentMonthDueInstallments();
  const dueMonthlyTotal = dueThisMonth.reduce((s, x) => s + x.metrics.nextInstallmentAmount, 0);
  const dueRecThisMonth = getCurrentMonthDueRecurringBills();
  const dueRecTotal = dueRecThisMonth.reduce((s, x) => s + x.remainingAmount, 0);
  const totalRemainingDebt = installments.reduce((s, p) => s + calcInstallmentMetrics(p).remainingDebt, 0);

  const safeToSpend = cashReady - dueMonthlyTotal - dueRecTotal - fixedMonthlyReserve;

  const safeEl = document.getElementById('summaryAvailable');
  if (safeEl) {
    safeEl.textContent = fmtMoney(safeToSpend) + ' ฿';
    safeEl.style.color = safeToSpend >= 0 ? '#4ade80' : '#ff7184';
  }
  const brEl = document.getElementById('safeSpendBreakdown');
  if (brEl) {
    const extraTxt = fixedMonthlyReserve > 0 ? ` − สำรอง ${fmtMoney(fixedMonthlyReserve)}` : '';
    brEl.textContent = `เงินสด ${fmtMoney(cashReady)} − งวดผ่อนรอชำระ ${fmtMoney(dueMonthlyTotal)} − บิลรอชำระ ${fmtMoney(dueRecTotal)}${extraTxt} ฿`;
  }

  document.getElementById('summaryCashReady').textContent = fmtMoney(cashReady) + ' ฿';
  document.getElementById('summarySp500').textContent = fmtMoney(totalInvestVal) + ' ฿';
  document.getElementById('summaryPending').textContent = fmtMoney(dueMonthlyTotal) + ' ฿';
  const recDueEl = document.getElementById('summaryRecurringDue');
  if (recDueEl) recDueEl.textContent = fmtMoney(dueRecTotal) + ' ฿';
  document.getElementById('summaryTotalDebt').textContent = fmtMoney(totalRemainingDebt) + ' ฿';

  document.getElementById('monthInc').textContent = '+' + fmtMoney(mInc) + ' ฿';
  document.getElementById('monthExp').textContent = '-' + fmtMoney(mExp) + ' ฿';
  const net = mInc - mExp;
  const netEl = document.getElementById('monthNet');
  netEl.textContent = (net >= 0 ? '+' : '') + fmtMoney(net) + ' ฿';
  netEl.style.color = net >= 0 ? '#4ade80' : '#ff7184';

  const instBadge = document.getElementById('sumInstBadge');
  if (instBadge) instBadge.textContent = `${installments.length} รายการ · ${fmtMoney(dueMonthlyTotal)} ฿`;

  const dashInst = document.getElementById('dashboardInstallmentTable');
  if (dashInst) {
    if (!installments.length) {
      dashInst.innerHTML = '<div class="empty-msg">ไม่มีรายการผ่อนชำระ</div>';
    } else {
      dashInst.innerHTML = installments.map(p => {
        const m = calcInstallmentMetrics(p);
        const isDone = m.remainingCount === 0;
        return `<div class="dash-inst-row">
          <div>
            <strong>${escapeHTML(p.name)}</strong><br>
            <span class="dash-inst-badge">จ่ายแล้ว ${m.paid}/${m.total} งวด · เหลือ ${m.remainingCount} งวด</span>
          </div>
          <div style="text-align:right">
            <strong style="color:${isDone ? '#4ade80' : '#fb7185'}">${fmtMoney(m.remainingDebt)} ฿</strong><br>
            <small style="color:#94a3b8">${isDone ? 'ผ่อนครบแล้ว' : 'งวดถัดไป ' + fmtMoney(m.nextInstallmentAmount) + ' ฿'}</small>
          </div>
        </div>`;
      }).join('');
    }
  }

  const recBadge = document.getElementById('sumRecBadge');
  if (recBadge) recBadge.textContent = `${recurringBills.length} รายการ · รอจ่าย ${fmtMoney(dueRecTotal)} ฿`;

  const dashRec = document.getElementById('dashboardRecurringTable');
  if (dashRec) {
    if (!recurringBills.length) {
      dashRec.innerHTML = '<div class="empty-msg">ยังไม่มีรายการจ่ายประจำ</div>';
    } else {
      dashRec.innerHTML = recurringBills.map(b => {
        const isInv = b.txType === 'ลงทุน';
        const freq = getRecurringFrequency(b);
        const freqLabel = getRecurringFrequencyLabel(freq);
        const info = calcRecurringRemainingInfo(b, now);
        const isDue = info.count > 0;
        const badgeText = isDue
          ? (freq === 'monthly'
              ? `บิลรอชำระ (${formatThaiDate(b.nextDueDate)})`
              : `รอจ่ายเดือนนี้ ${info.count} ครั้ง = ${fmtMoney(info.totalAmount)} ฿`)
          : `✓ จ่ายครบเดือนนี้แล้ว (ถัดไป ${formatThaiDate(b.nextDueDate)})`;
        return `<div class="dash-inst-row">
          <div>
            <strong>${escapeHTML(b.name)}</strong> <small style="color:#94a3b8">(${freqLabel})</small><br>
            <span class="rec-badge ${isInv ? 'is-invest' : ''} ${!isDue ? 'is-paid' : ''}">
              ${badgeText}
            </span>
          </div>
          <div style="text-align:right">
            <strong style="color:${isInv ? '#c4a5ff' : '#38bdf8'}">${fmtMoney(b.amount)} ฿</strong><br>
            <small style="color:#94a3b8">${escapeHTML(getRecurringScheduleText(b))}</small>
          </div>
        </div>`;
      }).join('');
    }
  }

  const barsDiv = document.getElementById('categoryBars');
  const sortedCats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
  if (!sortedCats.length) {
    barsDiv.innerHTML = '<div class="empty-msg">ยังไม่มีข้อมูลรายจ่ายเดือนนี้ค่ะ</div>';
  } else {
    barsDiv.innerHTML = sortedCats.map(([cat, val]) => {
      const pct = mExp > 0 ? Math.round((val / mExp) * 100) : 0;
      return `<div class="bar-row">
        <div class="bar-label"><span>${escapeHTML(cat)} (${pct}%)</span><span>${fmtMoney(val)} ฿</span></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div>
      </div>`;
    }).join('');
  }
  renderAnalyticsDashboard();
}

// ============================================================================
// 8B. Analytics Dashboard (Offline Pure SVG Charts)
// ============================================================================
let dashboardPeriodMonths = 3;

function setDashboardPeriod(months) {
  dashboardPeriodMonths = Number(months) || 3;
  document.querySelectorAll('#dashPeriodFilter .dash-pill').forEach(btn => {
    btn.classList.toggle('active', Number(btn.getAttribute('data-months')) === dashboardPeriodMonths);
  });
  renderAnalyticsDashboard();
}

function getRecentMonthsList(count) {
  const res = [];
  const now = new Date();
  const thaiMonthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = `${thaiMonthsShort[d.getMonth()]} ${String(d.getFullYear() + 543).slice(-2)}`;
    res.push({ ym, label, offsetFromNow: i });
  }
  return res;
}

function renderAnalyticsDashboard() {
  const insightEl = document.getElementById('dashInsightCard');
  const donutEl = document.getElementById('dashDonutContainer');
  const barChartEl = document.getElementById('dashIncomeExpenseChart');
  const trendChartEl = document.getElementById('dashWealthTrendChart');
  if (!donutEl || !barChartEl || !trendChartEl) return;

  const now = new Date();
  const curYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let variableExp = 0;
  let paidInstallmentExp = 0;
  let paidInvestExp = 0;

  transactions.forEach(t => {
    if (String(t.date || '').startsWith(curYm)) {
      const amt = Number(t.amount) || 0;
      if (t.type === 'ลงทุน') {
        paidInvestExp += amt;
      } else if (t.type === 'รายจ่าย') {
        if (t.category === 'ผ่อนของ/หนี้สิน') paidInstallmentExp += amt;
        else variableExp += amt;
      }
    }
  });

  const dueInstAmt = getCurrentMonthDueInstallments().reduce((s, x) => s + x.metrics.nextInstallmentAmount, 0);
  const totalInstCommitment = paidInstallmentExp + dueInstAmt;

  const dueRecBills = getCurrentMonthDueRecurringBills();
  const dueRecExpense = dueRecBills.filter(x => x.bill.txType !== 'ลงทุน').reduce((s, x) => s + x.remainingAmount, 0);
  const dueRecInvest = dueRecBills.filter(x => x.bill.txType === 'ลงทุน').reduce((s, x) => s + x.remainingAmount, 0);
  const totalInvestCommitment = paidInvestExp + dueRecInvest;

  const segments = [
    { label: 'กิน/ใช้ทั่วไป & บิล', value: variableExp + dueRecExpense, color: '#38bdf8' },
    { label: 'งวดผ่อนชำระเดือนนี้', value: totalInstCommitment, color: '#f8c84e' },
    { label: 'ออม / ลงทุน DCA', value: totalInvestCommitment, color: '#c4a5ff' }
  ];
  const totalStructure = segments.reduce((s, x) => s + x.value, 0);

  if (totalStructure <= 0) {
    donutEl.innerHTML = '<div class="empty-msg" style="width:100%">ยังไม่มีข้อมูลการใช้จ่ายหรือภาระในเดือนนี้ค่ะ</div>';
  } else {
    const r = 50;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const circlesSvg = segments.map(seg => {
      const pct = seg.value / totalStructure;
      const dash = pct * circ;
      const svgSeg = `<circle cx="68" cy="68" r="${r}" fill="none" stroke="${seg.color}" stroke-width="18"
        stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}"
        stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 68 68)" />`;
      offset += dash;
      return svgSeg;
    }).join('');

    const legendHtml = segments.map(seg => {
      const pct = totalStructure > 0 ? Math.round((seg.value / totalStructure) * 100) : 0;
      return `<div class="donut-legend-item">
        <span class="donut-legend-left"><i class="legend-dot-sm" style="background:${seg.color}"></i>${seg.label} (${pct}%)</span>
        <strong>${fmtMoney(seg.value)} ฿</strong>
      </div>`;
    }).join('');

    donutEl.innerHTML = `
      <div class="donut-svg-wrap">
        <svg viewBox="0 0 136 136">${circlesSvg}</svg>
        <div class="donut-center-text">
          <small>รวมภาระ/ใช้จ่าย</small>
          <strong>${fmtMoney(totalStructure)}</strong>
        </div>
      </div>
      <div class="donut-legend-list">${legendHtml}</div>
    `;
  }

  if (insightEl) {
    const activePlans = installments.map(p => ({ name: p.name, m: calcInstallmentMetrics(p) })).filter(x => x.m.remainingCount > 0);
    activePlans.sort((a, b) => a.m.remainingCount - b.m.remainingCount);
    const nearestPlan = activePlans[0];
    const debtRatio = totalStructure > 0 ? Math.round((totalInstCommitment / totalStructure) * 100) : 0;
    if (nearestPlan) {
      insightEl.innerHTML = `💡 <strong>สรุปสุขภาพการเงิน:</strong> สัดส่วนค่างวดผ่อนคิดเป็น <strong>${debtRatio}%</strong> ของภาระเดือนนี้ · ใกล้ปลดหนี้ <strong>${escapeHTML(nearestPlan.name)}</strong> ที่สุดแล้ว (เหลืออีกแค่ <strong>${nearestPlan.m.remainingCount} งวด</strong> ค่ะ!)`;
    } else {
      insightEl.innerHTML = `🎉 <strong>ยอดเยี่ยมมากค่ะ!</strong> ตอนนี้ไม่มีภาระหนี้ผ่อนคงเหลือแล้ว สามารถโฟกัสเก็บออมและการลงทุนได้เต็มที่เลยค่ะ`;
    }
  }

  const monthsList = getRecentMonthsList(dashboardPeriodMonths);
  const monthlyStats = monthsList.map(m => {
    let inc = 0, exp = 0;
    transactions.forEach(t => {
      if (String(t.date || '').startsWith(m.ym)) {
        const amt = Number(t.amount) || 0;
        if (t.type === 'รายรับ') inc += amt;
        else if (t.type === 'รายจ่าย' || t.type === 'ลงทุน') exp += amt;
      }
    });
    return { ...m, inc, exp };
  });

  const maxBarVal = Math.max(1000, ...monthlyStats.map(s => Math.max(s.inc, s.exp)));
  const svgW = Math.max(320, monthsList.length * 64);
  const svgH = 165;
  const chartTop = 22;
  const chartBottom = 136;
  const plotH = chartBottom - chartTop;
  const colW = svgW / monthsList.length;
  const barW = Math.min(18, Math.max(10, colW * 0.28));

  const gridLines = [0, 0.5, 1].map(ratio => {
    const y = chartBottom - ratio * plotH;
    return `<line x1="8" y1="${y.toFixed(1)}" x2="${svgW - 8}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3,3" />`;
  }).join('');

  const barsSvg = monthlyStats.map((st, idx) => {
    const cx = idx * colW + colW / 2;
    const hInc = (st.inc / maxBarVal) * plotH;
    const hExp = (st.exp / maxBarVal) * plotH;
    const yInc = chartBottom - hInc;
    const yExp = chartBottom - hExp;
    const incShort = st.inc >= 1000 ? (st.inc / 1000).toFixed(1) + 'k' : (st.inc > 0 ? Math.round(st.inc) : '');
    const expShort = st.exp >= 1000 ? (st.exp / 1000).toFixed(1) + 'k' : (st.exp > 0 ? Math.round(st.exp) : '');
    return `
      <rect x="${(cx - barW - 2).toFixed(1)}" y="${yInc.toFixed(1)}" width="${barW}" height="${Math.max(2, hInc).toFixed(1)}" rx="4" fill="#4ade80" />
      ${incShort ? `<text x="${(cx - barW / 2 - 2).toFixed(1)}" y="${(yInc - 4).toFixed(1)}" text-anchor="middle" fill="#86efac" font-size="9.5" font-weight="700">${incShort}</text>` : ''}
      <rect x="${(cx + 2).toFixed(1)}" y="${yExp.toFixed(1)}" width="${barW}" height="${Math.max(2, hExp).toFixed(1)}" rx="4" fill="#fb7185" />
      ${expShort ? `<text x="${(cx + barW / 2 + 2).toFixed(1)}" y="${(yExp - 4).toFixed(1)}" text-anchor="middle" fill="#fda4af" font-size="9.5" font-weight="700">${expShort}</text>` : ''}
      <text x="${cx.toFixed(1)}" y="154" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-weight="700">${st.label}</text>
    `;
  }).join('');

  barChartEl.innerHTML = `<svg viewBox="0 0 ${svgW} ${svgH}">${gridLines}${barsSvg}</svg>`;

  const currentInvest = totalInvestmentPortfolio();
  const currentDebt = installments.reduce((s, p) => s + calcInstallmentMetrics(p).remainingDebt, 0);

  const trendPoints = monthsList.map(m => {
    const investAfter = transactions
      .filter(t => t.type === 'ลงทุน' && String(t.date || '').slice(0, 7) > m.ym)
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const estInvest = Math.max(0, currentInvest - investAfter);

    const debtPaidAfter = transactions
      .filter(t => t.type === 'รายจ่าย' && t.category === 'ผ่อนของ/หนี้สิน' && String(t.date || '').slice(0, 7) > m.ym)
      .reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const estDebt = Math.max(0, currentDebt + debtPaidAfter);

    return { ...m, estInvest, estDebt };
  });

  const maxTrendVal = Math.max(1000, ...trendPoints.map(p => Math.max(p.estInvest, p.estDebt)));
  const invCoords = trendPoints.map((p, idx) => {
    const x = idx * colW + colW / 2;
    const y = chartBottom - (p.estInvest / maxTrendVal) * plotH;
    return { x, y, val: p.estInvest, label: p.label };
  });
  const debtCoords = trendPoints.map((p, idx) => {
    const x = idx * colW + colW / 2;
    const y = chartBottom - (p.estDebt / maxTrendVal) * plotH;
    return { x, y, val: p.estDebt };
  });

  const invPolyline = invCoords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const debtPolyline = debtCoords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  const trendDotsSvg = invCoords.map((ic, idx) => {
    const dc = debtCoords[idx];
    const invTxt = ic.val >= 1000 ? (ic.val / 1000).toFixed(1) + 'k' : Math.round(ic.val);
    const debtTxt = dc.val >= 1000 ? (dc.val / 1000).toFixed(1) + 'k' : Math.round(dc.val);
    return `
      <circle cx="${dc.x.toFixed(1)}" cy="${dc.y.toFixed(1)}" r="4" fill="#f8c84e" />
      <text x="${dc.x.toFixed(1)}" y="${(dc.y - 7).toFixed(1)}" text-anchor="middle" fill="#fde047" font-size="9.5" font-weight="700">${debtTxt}</text>
      <circle cx="${ic.x.toFixed(1)}" cy="${ic.y.toFixed(1)}" r="4" fill="#c4a5ff" />
      <text x="${ic.x.toFixed(1)}" y="${(ic.y + 13).toFixed(1)}" text-anchor="middle" fill="#d8b4fe" font-size="9.5" font-weight="700">${invTxt}</text>
      <text x="${ic.x.toFixed(1)}" y="154" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-weight="700">${ic.label}</text>
    `;
  }).join('');

  trendChartEl.innerHTML = `<svg viewBox="0 0 ${svgW} ${svgH}">
    ${gridLines}
    <polyline fill="none" stroke="#f8c84e" stroke-width="2.5" stroke-dasharray="4,3" points="${debtPolyline}" />
    <polyline fill="none" stroke="#c4a5ff" stroke-width="2.8" points="${invPolyline}" />
    ${trendDotsSvg}
  </svg>`;
}

function renderInvestments() {
  const groups = categoryGroups.investment || [];
  const totals = {};
  groups.forEach(g => totals[g.name] = getInvestmentGroupBalance(g.name));
  Object.keys(investState || {}).forEach(name => {
    if (totals[name] === undefined) totals[name] = getInvestmentGroupBalance(name);
  });
  const grand = Object.values(totals).reduce((a, b) => a + b, 0);

  const grandEl = document.getElementById('investGrandTotal');
  if (grandEl) grandEl.textContent = fmtMoney(grand) + ' ฿';

  const bars = document.getElementById('investmentBars');
  if (bars) {
    const active = Object.entries(totals).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    if (!active.length) {
      bars.innerHTML = '<div class="empty-msg">ยังไม่มีข้อมูลการลงทุนค่ะ</div>';
    } else {
      bars.innerHTML = active.map(([asset, val]) => {
        const pct = grand > 0 ? (val / grand) * 100 : 0;
        return `<div class="bar-row">
          <div class="bar-label"><span>${escapeHTML(asset)} (${pct.toFixed(1)}%)</span><span>${fmtMoney(val)} ฿</span></div>
          <div class="bar-bg"><div class="bar-fill invest-fill" style="width:${pct}%"></div></div>
        </div>`;
      }).join('');
    }
  }

  const invHistory = transactions
    .filter(t => t.type === 'ลงทุน')
    .sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')))
    .slice(0, 15);

  const target = document.getElementById('investmentHistory');
  if (target) {
    target.innerHTML = invHistory.length
      ? invHistory.map(t => {
          const escId = escapeHTML(t.id).replace(/'/g, "\\'");
          return `<div class="item-card history">
            <div class="item-left">
              <span class="item-cat">${escapeHTML(t.category)} <span class="date-small">(${escapeHTML(formatThaiDate(t.date))})</span></span>
              <span class="item-note">${escapeHTML(accountLabel(t.accountId))}${t.note ? ' · ' + escapeHTML(t.note) : ''}</span>
            </div>
            <div class="item-right">
              <span class="invest-amount">+${fmtMoney(t.amount)} ฿</span>
              <button type="button" class="edit-btn" onclick="openTransactionEditor('${escId}')" title="แก้ไข">✎</button>
              <button type="button" class="del-btn" onclick="deleteTransaction('${escId}')" title="ลบ">✕</button>
            </div>
          </div>`;
        }).join('')
      : '<div class="empty-msg">ยังไม่มีรายการ DCA เพิ่มเติม (ยอดตั้งต้นพอร์ตอยู่ในหน้าทรัพย์สินค่ะ)</div>';
  }
}

function toggleActionDrawer(drawerKey) {
  openActionDrawerKey = (openActionDrawerKey === drawerKey) ? '' : drawerKey;
  document.querySelectorAll('[data-drawer-key]').forEach(el => {
    el.classList.toggle('is-open', el.getAttribute('data-drawer-key') === openActionDrawerKey);
  });
}

function renderAssets() {
  fillAccountSelects();

  const cashTotal = totalLiquidCashBalance();
  const investTotal = totalInvestmentPortfolio();
  const totalAsset = cashTotal + investTotal;
  const totalDebt = installments.reduce((s, p) => s + calcInstallmentMetrics(p).remainingDebt, 0);

  document.getElementById('assetTotal').textContent = fmtMoney(totalAsset);
  document.getElementById('liabilityTotal').textContent = fmtMoney(totalDebt);
  document.getElementById('netAssetTotal').textContent = fmtMoney(totalAsset - totalDebt);

  const instBox = document.getElementById('installmentSummaryCards');
  const dueThisMonth = getCurrentMonthDueInstallments();
  const dueMonthlyTotal = dueThisMonth.reduce((s, x) => s + x.metrics.nextInstallmentAmount, 0);
  const dueTotalEl = document.getElementById('pendingLiabilityTotal');
  if (dueTotalEl) dueTotalEl.textContent = fmtMoney(dueMonthlyTotal) + ' ฿';

  if (instBox) {
    if (!installments.length) {
      instBox.innerHTML = '<div class="empty-msg">ยังไม่มีรายการผ่อนชำระ กด "+ เพิ่มผ่อน" ด้านบนได้ค่ะ</div>';
    } else {
      instBox.innerHTML = installments.map(p => {
        const m = calcInstallmentMetrics(p);
        const isDone = m.remainingCount === 0;
        const isDueSoon = !isDone && String(p.nextDueDate || '').startsWith(localDateKey(new Date()).slice(0, 7));
        const dKey = 'inst:' + p.id;
        const isOpen = openActionDrawerKey === dKey ? ' is-open' : '';
        return `<div class="installment-card ${isDueSoon ? 'due-highlight' : ''}">
          <div class="inst-top" onclick="toggleActionDrawer('${dKey}')" style="cursor:pointer">
            <div>
              <div class="inst-title">${escapeHTML(p.name)}</div>
              <div class="inst-sub">ครบกำหนดทุกวันที่ ${p.dueDay} · งวดปกติ ${fmtMoney(p.regularAmount)} ฿${p.lastAmount && Number(p.lastAmount) !== Number(p.regularAmount) ? ' · งวดสุดท้าย ' + fmtMoney(p.lastAmount) + ' ฿' : ''}</div>
            </div>
            <div class="inst-remain">
              <strong>${fmtMoney(m.remainingDebt)} ฿</strong>
              <small>หนี้คงเหลือสุทธิ</small>
            </div>
          </div>

          <div class="inst-progress-wrap" onclick="toggleActionDrawer('${dKey}')" style="cursor:pointer">
            <div class="inst-progress-labels">
              <span>จ่ายแล้ว <strong>${m.paid}</strong> / ${m.total} งวด (${fmtMoney(m.paidTotalAmount)} ฿)</span>
              <span>คงเหลือ <strong>${m.remainingCount}</strong> งวด</span>
            </div>
            <div class="inst-progress-bar">
              <div class="inst-progress-fill" style="width:${m.progressPct}%"></div>
            </div>
          </div>

          <div class="inst-next-row">
            <span>${isDone ? '🎉 ผ่อนชำระครบทุกงวดแล้ว' : `งวดที่ ${m.paid + 1}/${m.total} (${formatThaiDate(p.nextDueDate)}): <strong>${fmtMoney(m.nextInstallmentAmount)} ฿</strong>`}</span>
            ${isDone ? '' : `<button type="button" class="pay-inst-btn" onclick="payNextInstallment('${p.id}')">✓ จ่ายงวดนี้</button>`}
          </div>

          <div class="quick-3btn-bar${isOpen}" data-drawer-key="${dKey}" style="margin-top:10px;border-radius:10px">
            <button type="button" class="qbtn qbtn-edit" onclick="openLiabilityEditor('${p.id}')">✎ แก้ไขสัญญา/งวด</button>
            <button type="button" class="qbtn qbtn-clear" onclick="deleteInstallmentPlan('${p.id}')">🗑 ลบรายการผ่อน</button>
          </div>
        </div>`;
      }).join('');
    }
  }

  const recBox = document.getElementById('recurringBillsCards');
  const dueRecList = getCurrentMonthDueRecurringBills();
  const dueRecSum = dueRecList.reduce((s, x) => s + x.remainingAmount, 0);
  const recTotalEl = document.getElementById('recurringMonthlyTotal');
  if (recTotalEl) {
    recTotalEl.textContent = `${fmtMoney(dueRecSum)} ฿`;
  }

  if (recBox) {
    if (!recurringBills.length) {
      recBox.innerHTML = '<div class="empty-msg">ยังไม่มีรายการจ่ายประจำ กด "+ เพิ่มรายการ" ด้านบนได้ค่ะ</div>';
    } else {
      const now = new Date();
      recBox.innerHTML = recurringBills.map(b => {
        const isInv = b.txType === 'ลงทุน';
        const freq = getRecurringFrequency(b);
        const freqLabel = getRecurringFrequencyLabel(freq);
        const unitLabel = freq === 'daily' ? 'ต่อวัน' : freq === 'weekly' ? 'ต่อสัปดาห์' : 'ต่อเดือน';
        const info = calcRecurringRemainingInfo(b, now);
        const isDue = info.count > 0;
        const badgeText = isDue
          ? (freq === 'monthly'
              ? `บิลรอชำระ: ${formatThaiDate(b.nextDueDate)}`
              : `รอจ่ายในเดือนนี้ ${info.count} ครั้ง = ${fmtMoney(info.totalAmount)} ฿ (ถัดไป ${formatThaiDate(b.nextDueDate)})`)
          : `✓ จ่ายครบในเดือนนี้แล้ว · ถัดไป ${formatThaiDate(b.nextDueDate)}`;
        const dKey = 'rec:' + b.id;
        const isOpen = openActionDrawerKey === dKey ? ' is-open' : '';
        return `<div class="installment-card ${isDue ? 'due-highlight' : ''}">
          <div class="inst-top" onclick="toggleActionDrawer('${dKey}')" style="cursor:pointer">
            <div>
              <div class="inst-title">${escapeHTML(b.name)} <span style="font-size:11px;font-weight:700;color:#7dd3fc">[${freqLabel}]</span></div>
              <div class="inst-sub">${escapeHTML(getRecurringScheduleText(b))} · หมวด: ${escapeHTML(b.category)} ${isInv ? '(เพิ่มเข้าพอร์ตลงทุน)' : ''}</div>
              <span class="rec-badge ${isInv ? 'is-invest' : ''} ${!isDue ? 'is-paid' : ''}">
                ${badgeText}
              </span>
            </div>
            <div class="inst-remain">
              <strong style="color:${isInv ? '#c4a5ff' : '#38bdf8'}">${fmtMoney(b.amount)} ฿</strong>
              <small>${unitLabel}</small>
            </div>
          </div>

          <div class="inst-next-row">
            <span style="color:#94a3b8">${escapeHTML(b.note || 'แตะชื่อรายการเพื่อแก้ไขหรือลบ')}</span>
            <button type="button" class="pay-rec-btn ${isInv ? 'is-invest' : ''}" onclick="payRecurringBill('${b.id}')">
              ${isInv ? (isDue ? '✓ ตัดลงทุนรอบนี้' : '✓ ตัดลงทุนล่วงหน้า') : (isDue ? '✓ จ่ายรอบนี้' : '✓ จ่ายล่วงหน้า')}
            </button>
          </div>

          <div class="quick-3btn-bar${isOpen}" data-drawer-key="${dKey}" style="margin-top:10px;border-radius:10px">
            <button type="button" class="qbtn qbtn-edit" onclick="openRecurringEditor('${b.id}')">✎ แก้ไขรายการ/ยอดเงิน</button>
            <button type="button" class="qbtn qbtn-clear" onclick="deleteRecurringBill('${b.id}')">🗑 ลบรายการประจำ</button>
          </div>
        </div>`;
      }).join('');
    }
  }

  const zeroAccCount = accounts.filter(a => accountBalance(a) === 0).length;
  const visibleAccounts = showZeroAccounts || zeroAccCount === accounts.length
    ? accounts
    : accounts.filter(a => accountBalance(a) !== 0);

  const groups = [['bank', 'บัญชีธนาคาร'], ['cash', 'เงินสด'], ['reserve', 'เงินสำรอง']];
  let accHTML = groups.map(([type, title]) => {
    const list = visibleAccounts.filter(a => a.type === type);
    if (!list.length) return '';
    const sum = list.reduce((s, a) => s + accountBalance(a), 0);
    return `<section class="account-group">
      <div class="account-group-head">
        <div><span>${title}</span><small>${list.length} บัญชี · แตะเพื่อแก้ไขยอด</small></div>
        <strong>${fmtMoney(sum)} <small>฿</small></strong>
      </div>
      ${list.map(a => {
        const dKey = 'acc:' + a.id;
        const isOpen = openActionDrawerKey === dKey ? ' is-open' : '';
        return `<div class="account-item-wrap">
          <button class="account-row" onclick="toggleActionDrawer('${dKey}'); showAccountDetail('${a.id}')">
            <span class="account-symbol">${type === 'cash' ? '฿' : type === 'bank' ? '🏦' : '◈'}</span>
            <span class="account-main"><b>${escapeHTML(a.name)}</b><small>${type === 'bank' ? 'บัญชีธนาคาร' : type === 'cash' ? 'เงินสด' : 'เงินสำรอง'}</small></span>
            <strong>${fmtMoney(accountBalance(a))} <small>฿</small></strong>
            <span class="row-chevron">▾</span>
          </button>
          <div class="quick-3btn-bar${isOpen}" data-drawer-key="${dKey}">
            <button type="button" class="qbtn qbtn-edit" onclick="editAccountCurrentBalance('${a.id}')">✎ แก้ไขตัวเลข</button>
            <button type="button" class="qbtn qbtn-zero" onclick="zeroAccountBalance('${a.id}')">0 เคลียร์เป็นศูนย์</button>
            <button type="button" class="qbtn qbtn-clear" onclick="clearAccountHistoryKeepBalance('${a.id}')">🗑 เคลียร์ History</button>
          </div>
        </div>`;
      }).join('')}
    </section>`;
  }).join('');

  if (zeroAccCount > 0 && zeroAccCount < accounts.length) {
    accHTML += `<button type="button" class="show-zero-toggle-btn" style="border-radius:12px;border:1px dashed rgba(148,163,184,.25);margin-bottom:10px" onclick="showZeroAccounts=!showZeroAccounts;renderAssets()">
      ${showZeroAccounts ? '▲ ซ่อนบัญชีที่ยอดเป็น 0.00 ฿' : `▼ แสดงบัญชีที่ยอดเป็น 0.00 ฿ (${zeroAccCount} บัญชี)`}
    </button>`;
  }
  document.getElementById('accountGroups').innerHTML = accHTML || '<div class="empty-msg">ยังไม่มีบัญชีเงินสดหรือธนาคาร กด “+ เพิ่มบัญชี” ด้านบนเพื่อเริ่มต้นค่ะ</div>';

  const invGroups = categoryGroups.investment || [];
  const zeroInvCount = invGroups.filter(g => getInvestmentGroupBalance(g.name) === 0).length;
  const visibleInvGroups = showZeroInvestAssets || zeroInvCount === invGroups.length
    ? invGroups
    : invGroups.filter(g => getInvestmentGroupBalance(g.name) !== 0);

  const invContainer = document.getElementById('investmentAssetGroups');
  if (invContainer) {
    const zeroToggleBtn = (zeroInvCount > 0 && zeroInvCount < invGroups.length)
      ? `<button type="button" class="show-zero-toggle-btn" onclick="showZeroInvestAssets=!showZeroInvestAssets;renderAssets()">
          ${showZeroInvestAssets ? '▲ ซ่อนกองทุนที่ยอดเป็น 0.00 ฿' : `▼ แสดงกองทุนที่ยอดเป็น 0.00 ฿ (${zeroInvCount} รายการ)`}
        </button>`
      : '';

    invContainer.innerHTML = `<section class="account-group">
      <div class="account-group-head">
        <div><span>พอร์ตลงทุนแยกตามกองทุน</span><small>${visibleInvGroups.length} รายการ · แตะเพื่ออัปเดตมูลค่า</small></div>
        <strong style="color:#c4a5ff">${fmtMoney(investTotal)} <small>฿</small></strong>
      </div>
      ${visibleInvGroups.map(g => {
        const escName = escapeHTML(g.name).replace(/'/g, "\\'");
        const dKey = 'inv:' + g.name;
        const isOpen = openActionDrawerKey === dKey ? ' is-open' : '';
        return `<div class="account-item-wrap">
          <button class="account-row" onclick="toggleActionDrawer('${escName.replace(/^/, 'inv:')}')">
            <span class="account-symbol" style="background:#2b2147;color:#c4a5ff">↗</span>
            <span class="account-main"><b>${escapeHTML(g.name)}</b><small>กองทุน / สินทรัพย์ลงทุน</small></span>
            <strong style="color:#c4a5ff">${fmtMoney(getInvestmentGroupBalance(g.name))} <small>฿</small></strong>
            <span class="row-chevron">▾</span>
          </button>
          <div class="quick-3btn-bar${isOpen}" data-drawer-key="${escapeHTML(dKey)}">
            <button type="button" class="qbtn qbtn-edit" onclick="editInvestmentGroupBalance('${escName}')">✎ แก้ไขมูลค่าพอร์ต</button>
            <button type="button" class="qbtn qbtn-zero" onclick="zeroInvestmentGroupBalance('${escName}')">0 เคลียร์เป็นศูนย์</button>
            <button type="button" class="qbtn qbtn-clear" onclick="clearInvestmentGroupHistoryKeepBalance('${escName}')">🗑 เคลียร์ History</button>
          </div>
        </div>`;
      }).join('')}
      ${zeroToggleBtn}
    </section>`;
  }
}

function renderBottomBar() {
  const cashReady = totalLiquidCashBalance();
  const dueThisMonth = getCurrentMonthDueInstallments();
  const dueMonthlyTotal = dueThisMonth.reduce((s, x) => s + x.metrics.nextInstallmentAmount, 0);
  const dueRecTotal = getCurrentMonthDueRecurringBills().reduce((s, x) => s + x.remainingAmount, 0);
  const safeToSpend = cashReady - dueMonthlyTotal - dueRecTotal - fixedMonthlyReserve;
  const totalInvestVal = totalInvestmentPortfolio();

  const balEl = document.getElementById('totalBalance');
  if (balEl) {
    balEl.textContent = fmtMoney(cashReady) + ' ฿';
    balEl.style.color = cashReady >= 0 ? '#4ade80' : '#ff7184';
  }
  const safeEl = document.getElementById('bottomSafeSpend');
  if (safeEl) {
    safeEl.textContent = fmtMoney(safeToSpend) + ' ฿';
    safeEl.style.color = safeToSpend >= 0 ? '#7dd3fc' : '#ff7184';
  }
  const spEl = document.getElementById('bottomSp500');
  if (spEl) spEl.textContent = fmtMoney(totalInvestVal) + ' ฿';
}

function renderCalendar() {
  const y = calendarCursor.getFullYear(), m = calendarCursor.getMonth();
  document.getElementById('calendarMonthLabel').textContent = new Date(y, m, 1).toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
  const first = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const todayKey = localDateKey(new Date());

  let html = '';
  for (let i = 0; i < first; i++) html += '<div class="calendar-cell empty"></div>';
  for (let d = 1; d <= days; d++) {
    const key = localDateKey(new Date(y, m, d));
    const dayTxs = transactions.filter(t => t.date === key);
    const types = [...new Set(dayTxs.map(t => t.type))];
    const hasDue = installments.some(p => calcInstallmentMetrics(p).remainingCount > 0 && p.nextDueDate === key);
    const hasRec = recurringBills.some(b => b.nextDueDate === key);
    const isToday = key === todayKey;
    html += `<button class="calendar-cell ${selectedCalendarDate === key ? 'selected' : ''} ${isToday ? 'today-cell' : ''}" onclick="selectCalendarDate('${key}')">
      <span>${d}</span>
      <i class="calendar-dots">
        ${types.map(t => `<em class="${t === 'รายรับ' ? 'income-dot' : t === 'โอน' ? 'transfer-dot' : t === 'ลงทุน' ? 'invest-dot' : 'expense-dot'}"></em>`).join('')}
        ${hasDue ? '<em class="due-dot"></em>' : ''}
        ${hasRec ? '<em class="rec-dot"></em>' : ''}
      </i>
    </button>`;
  }
  document.getElementById('calendarGrid').innerHTML = html;
  renderSelectedDay();
}

function changeCalendarMonth(delta) {
  calendarCursor.setMonth(calendarCursor.getMonth() + delta);
  renderCalendar();
}

function selectCalendarDate(key) {
  selectedCalendarDate = key;
  renderCalendar();
}

function renderSelectedDay() {
  const rows = transactions.filter(t => t.date === selectedCalendarDate);
  const dues = installments.filter(p => calcInstallmentMetrics(p).remainingCount > 0 && p.nextDueDate === selectedCalendarDate);
  const recs = recurringBills.filter(b => b.nextDueDate === selectedCalendarDate);
  document.getElementById('selectedDayLabel').textContent = formatThaiDate(selectedCalendarDate);

  const inc = rows.filter(t => t.type === 'รายรับ').reduce((s, t) => s + Number(t.amount), 0);
  const exp = rows.filter(t => t.type === 'รายจ่าย' || t.type === 'ลงทุน').reduce((s, t) => s + Number(t.amount), 0);
  document.getElementById('selectedDayTotal').textContent = `รับ ${fmtMoney(inc)} · จ่าย ${fmtMoney(exp)}`;

  const box = document.getElementById('calendarTransactions');
  let html = '';
  dues.forEach(p => {
    const m = calcInstallmentMetrics(p);
    html += `<div class="transaction-row liability-calendar-row">
      <span class="transaction-mark" style="color:#f8c84e;background:rgba(248,200,78,.15)">!</span>
      <span class="transaction-copy"><b>งวดผ่อนรอชำระ: ${escapeHTML(p.name)}</b><small>งวดที่ ${m.paid + 1}/${m.total} · กดจ่ายได้ที่หน้าทรัพย์สิน</small></span>
      <strong style="color:#f8c84e">${fmtMoney(m.nextInstallmentAmount)} ฿</strong>
    </div>`;
  });
  recs.forEach(b => {
    html += `<div class="transaction-row" style="border-left:3px solid #38bdf8;padding-left:8px">
      <span class="transaction-mark" style="color:#38bdf8;background:rgba(56,189,248,.15)">🔁</span>
      <span class="transaction-copy"><b>บิลรอชำระ: ${escapeHTML(b.name)}</b><small>${escapeHTML(b.category)} · กดจ่ายได้ที่หน้าทรัพย์สิน</small></span>
      <strong style="color:#38bdf8">${fmtMoney(b.amount)} ฿</strong>
    </div>`;
  });
  rows.forEach(t => {
    const isInc = t.type === 'รายรับ', isTrans = t.type === 'โอน', isInv = t.type === 'ลงทุน';
    const color = isInc ? '#4ade80' : isTrans ? '#38bdf8' : isInv ? '#c4a5ff' : '#ff7184';
    const sign = isInc ? '+' : isTrans ? '⇄' : '−';
    const escId = escapeHTML(t.id).replace(/'/g, "\\'");
    html += `<div class="transaction-row">
      <span class="transaction-mark" style="color:${color};background:${color}18">${sign}</span>
      <span class="transaction-copy"><b>${escapeHTML(t.category)}</b><small>${escapeHTML(t.note || accountLabel(t.accountId))}</small></span>
      <strong style="color:${color}">${sign}${fmtMoney(t.amount)} ฿</strong>
      <button type="button" class="edit-btn" style="min-width:30px;min-height:30px;font-size:12px" onclick="openTransactionEditor('${escId}')" title="แก้ไข">✎</button>
      <button type="button" class="del-btn" style="min-width:30px;min-height:30px;font-size:12px" onclick="deleteTransaction('${escId}')" title="ลบ">✕</button>
    </div>`;
  });
  box.innerHTML = html || '<div class="empty-msg">ไม่มีรายการในวันที่เลือก กด "+ เพิ่ม" ด้านบนเพื่อจดย้อนหลังได้ค่ะ</div>';
}

// ============================================================================
// 9. Account, Investment, Installment & Recurring Editors + Quick 3-Buttons
// ============================================================================
function accountLabel(id) {
  return accounts.find(a => a.id === id)?.name || 'บัญชีหลัก';
}

function fillAccountSelects() {
  const opts = accounts.map(a => `<option value="${escapeHTML(a.id)}">${escapeHTML(a.name)}</option>`).join('');
  const mainAccId = (accounts.find(a => a.id === 'acc-main-bank') || accounts[0])?.id || '';
  ['txAccount', 'investAccount', 'transferFrom', 'transferTo', 'txEditAccount', 'txEditFromAccount', 'txEditToAccount'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      const prev = el.value;
      el.innerHTML = opts;
      if ([...el.options].some(o => o.value === prev)) {
        el.value = prev;
      } else if (mainAccId && id !== 'transferTo') {
        el.value = mainAccId;
      }
    }
  });
  const tCat = document.getElementById('transferCategory');
  if (tCat) {
    tCat.innerHTML = (categoryGroups.transfer || []).map(c => `<option value="${escapeHTML(c.name)}">${escapeHTML(c.name)}</option>`).join('');
  }
}

function refreshCategorySelect(preferred) {
  const select = document.getElementById('category');
  if (!select) return;
  const grp = currentType === 'รายรับ' ? 'income' : 'expense';
  const list = categoryGroups[grp] || [];
  select.innerHTML = list.map(c => `<option value="${escapeHTML(c.name)}">${escapeHTML(c.name)}</option>`).join('');
  if (preferred && list.some(c => c.name === preferred)) select.value = preferred;
}

function refreshInvestmentSelect(preferred) {
  const select = document.getElementById('investAsset');
  if (!select) return;
  const list = categoryGroups.investment || [];
  select.innerHTML = list.map(c => `<option value="${escapeHTML(c.name)}">${escapeHTML(c.name)}</option>`).join('');
  if (preferred && list.some(c => c.name === preferred)) select.value = preferred;
}

function refreshRecurringCategorySelect(preferred = '') {
  const typeEl = document.getElementById('recurringTxType');
  const catEl = document.getElementById('recurringCategory');
  if (!typeEl || !catEl) return;
  const grp = typeEl.value === 'ลงทุน' ? 'investment' : 'expense';
  const list = categoryGroups[grp] || [];
  catEl.innerHTML = list.map(c => `<option value="${escapeHTML(c.name)}">${escapeHTML(c.name)}</option>`).join('');
  if (preferred && list.some(c => c.name === preferred)) catEl.value = preferred;
}

function onRecurringFrequencyChange(autoUpdateNextDue = true) {
  const freq = document.getElementById('recurringFrequency')?.value || 'monthly';
  const grid = document.getElementById('recurringAmountScheduleGrid');
  const amtLabel = document.getElementById('recurringAmountLabel');
  const monthlyWrap = document.getElementById('recurringMonthlyDayWrap');
  const weeklyWrap = document.getElementById('recurringWeeklyDayWrap');

  if (freq === 'daily') {
    if (amtLabel) amtLabel.textContent = 'ยอดเงินต่อวัน (บาท)';
    if (monthlyWrap) monthlyWrap.style.display = 'none';
    if (weeklyWrap) weeklyWrap.style.display = 'none';
    if (grid) grid.style.gridTemplateColumns = '1fr';
  } else if (freq === 'weekly') {
    if (amtLabel) amtLabel.textContent = 'ยอดเงินต่อสัปดาห์ (บาท)';
    if (monthlyWrap) monthlyWrap.style.display = 'none';
    if (weeklyWrap) weeklyWrap.style.display = 'block';
    if (grid) grid.style.gridTemplateColumns = '1fr 1fr';
  } else {
    if (amtLabel) amtLabel.textContent = 'ยอดเงินต่อเดือน (บาท)';
    if (monthlyWrap) monthlyWrap.style.display = 'block';
    if (weeklyWrap) weeklyWrap.style.display = 'none';
    if (grid) grid.style.gridTemplateColumns = '1fr 1fr';
  }

  if (autoUpdateNextDue) {
    syncRecurringNextDueFromSchedule();
  }
}

function syncRecurringNextDueFromSchedule() {
  const freq = document.getElementById('recurringFrequency')?.value || 'monthly';
  const dueDay = Number(document.getElementById('recurringDay')?.value) || 1;
  const weekday = Number(document.getElementById('recurringWeekday')?.value ?? 1);
  const nextDueEl = document.getElementById('recurringNextDue');
  if (nextDueEl) {
    nextDueEl.value = computeNextDueDateForFrequency(freq, dueDay, weekday, new Date());
  }
}

function openRecurringEditor(id = '') {
  const b = recurringBills.find(x => x.id === id);
  document.getElementById('recurringModalTitle').textContent = b ? 'แก้ไขรายการจ่ายประจำ' : 'เพิ่มรายการจ่ายประจำ';
  document.getElementById('recurringEditId').value = b ? b.id : '';
  document.getElementById('recurringName').value = b ? b.name : '';
  document.getElementById('recurringAmount').value = b ? b.amount : '';

  const freq = b ? getRecurringFrequency(b) : 'monthly';
  document.getElementById('recurringFrequency').value = freq;
  document.getElementById('recurringDay').value = b ? (b.dueDay || 1) : 1;
  document.getElementById('recurringWeekday').value = b && b.weekday !== undefined ? String(b.weekday) : '1';
  document.getElementById('recurringTxType').value = b ? (b.txType || 'รายจ่าย') : 'รายจ่าย';
  refreshRecurringCategorySelect(b ? b.category : '');

  onRecurringFrequencyChange(false);
  if (b && b.nextDueDate) {
    document.getElementById('recurringNextDue').value = b.nextDueDate;
  } else {
    syncRecurringNextDueFromSchedule();
  }

  document.getElementById('recurringNote').value = b ? (b.note || '') : '';
  document.getElementById('recurringModal').style.display = 'flex';
}
function closeRecurringEditor() { document.getElementById('recurringModal').style.display = 'none'; }
function saveRecurringBill() {
  const id = document.getElementById('recurringEditId').value;
  const name = document.getElementById('recurringName').value.trim();
  const frequency = document.getElementById('recurringFrequency').value || 'monthly';
  const amount = Number(document.getElementById('recurringAmount').value);
  const dueDay = Number(document.getElementById('recurringDay').value) || 1;
  const weekday = Number(document.getElementById('recurringWeekday').value ?? 1);
  const txType = document.getElementById('recurringTxType').value;
  const category = document.getElementById('recurringCategory').value;
  const nextDueDate = document.getElementById('recurringNextDue').value || computeNextDueDateForFrequency(frequency, dueDay, weekday, new Date());
  const note = document.getElementById('recurringNote').value.trim();

  if (!name || !Number.isFinite(amount) || amount <= 0) {
    return showToast('กรุณาตรวจสอบชื่อรายการและยอดเงินให้ถูกต้องค่ะ', 'error');
  }
  if (frequency === 'monthly' && (dueDay < 1 || dueDay > 31)) {
    return showToast('กรุณาระบุวันตัดรอบทุกเดือนระหว่าง 1–31 ค่ะ', 'error');
  }

  const payload = {
    name,
    frequency,
    amount: Number(amount.toFixed(2)),
    dueDay: frequency === 'monthly' ? dueDay : 1,
    weekday: frequency === 'weekly' ? weekday : 1,
    txType,
    category,
    nextDueDate,
    note
  };
  if (id) {
    Object.assign(recurringBills.find(x => x.id === id), payload);
  } else {
    recurringBills.push({ id: 'rec-' + Date.now(), ...payload });
  }
  saveRecurringBills();
  closeRecurringEditor();
  refreshEverything();
  showToast('บันทึกรายการจ่ายประจำเรียบร้อยค่ะ', 'success');
}

async function deleteRecurringBill(id) {
  const b = recurringBills.find(x => x.id === id);
  if (!b) return;
  const ok = await appConfirm(`ต้องการลบรายการจ่ายประจำ “${b.name}” ออกใช่ไหมคะ?`, 'ลบรายการจ่ายประจำ', true);
  if (!ok) return;
  recurringBills = recurringBills.filter(x => x.id !== id);
  saveRecurringBills();
  refreshEverything();
  showToast('ลบรายการจ่ายประจำแล้วค่ะ', 'info');
}

function openAccountEditor(id = '') {
  const a = accounts.find(x => x.id === id);
  document.getElementById('accountModalTitle').textContent = a ? 'แก้ไขบัญชี' : 'เพิ่มกระเป๋าเงิน';
  document.getElementById('accountEditId').value = a ? a.id : '';
  document.getElementById('accountName').value = a ? a.name : '';
  document.getElementById('accountType').value = a ? a.type : 'bank';
  document.getElementById('accountOpening').value = a ? a.opening : 0;
  document.getElementById('accountModal').style.display = 'flex';
}
function closeAccountEditor() { document.getElementById('accountModal').style.display = 'none'; }
function saveAccount() {
  const id = document.getElementById('accountEditId').value;
  const name = document.getElementById('accountName').value.trim();
  const type = document.getElementById('accountType').value;
  const opening = Number(document.getElementById('accountOpening').value) || 0;
  if (!name) return showToast('กรุณากรอกชื่อบัญชีค่ะ', 'error');
  if (id) {
    Object.assign(accounts.find(a => a.id === id), { name, type, opening });
  } else {
    accounts.push({ id: 'acc-' + Date.now(), name, type, opening, hiddenTxKeys: [] });
  }
  saveAccounts();
  closeAccountEditor();
  refreshEverything();
  showToast('บันทึกบัญชีเรียบร้อยแล้วค่ะ', 'success');
}

function showAccountDetail(id) {
  const acc = accounts.find(a => a.id === id);
  const box = document.getElementById('accountDetail');
  if (!acc || !box) return;
  const hiddenSet = new Set(Array.isArray(acc.hiddenTxKeys) ? acc.hiddenTxKeys : []);
  const rows = transactions
    .filter(t => !hiddenSet.has(txFingerprint(t)) && (t.accountId === id || t.fromAccountId === id || t.toAccountId === id))
    .slice().reverse().slice(0, 12);

  box.style.display = 'block';
  box.innerHTML = `<div class="detail-top">
      <div><div class="eyebrow">ACCOUNT DETAIL</div><h3>${escapeHTML(acc.name)}</h3></div>
      <div style="display:flex;gap:6px">
        <button class="secondary-btn" style="min-height:36px;padding:4px 10px" onclick="openAccountEditor('${acc.id}')">ตั้งค่าบัญชี</button>
        <button class="danger-small" onclick="deleteAccount('${acc.id}')">ลบ</button>
      </div>
    </div>
    <p style="color:#93c5fd;font-size:14px">ยอดเงินปัจจุบัน: <strong>${fmtMoney(accountBalance(acc))} ฿</strong> (ยอดตั้งต้น ${fmtMoney(acc.opening)} ฿)</p>
    ${rows.length ? rows.map(t => `<div class="transaction-row">
      <span class="transaction-copy"><b>${escapeHTML(t.category)}</b><small>${escapeHTML(formatThaiDate(t.date))} · ${escapeHTML(t.note || t.type)}</small></span>
      <strong>${fmtMoney(t.amount)} ฿</strong>
    </div>`).join('') : '<div class="empty-msg">ไม่มีรายการเคลื่อนไหวในบัญชีนี้</div>'}`;
}

async function deleteAccount(id) {
  if (accounts.length <= 1) return showToast('ต้องมีอย่างน้อย 1 บัญชีหลักค่ะ', 'error');
  const ok = await appConfirm('ต้องการลบบัญชีนี้ใช่ไหมคะ?', 'ลบบัญชี', true);
  if (!ok) return;
  accounts = accounts.filter(a => a.id !== id);
  saveAccounts();
  document.getElementById('accountDetail').style.display = 'none';
  refreshEverything();
  showToast('ลบบัญชีเรียบร้อยแล้วค่ะ', 'info');
}

async function editAccountCurrentBalance(id) {
  const acc = accounts.find(a => a.id === id);
  if (!acc) return;
  const cur = accountBalance(acc);
  const raw = await appPrompt(`แก้ไขยอดเงินปัจจุบันของ “${acc.name}” (บาท):`, String(cur), 'แก้ไขยอดเงินบัญชี', 'number');
  if (raw === null) return;
  const target = Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(target)) return showToast('กรุณากรอกตัวเลขที่ถูกต้องค่ะ', 'error');
  const delta = Number((target - cur).toFixed(2));
  acc.opening = Number(((Number(acc.opening) || 0) + delta).toFixed(2));
  saveAccounts();
  refreshEverything();
  showToast(`ปรับยอด ${acc.name} เป็น ${fmtMoney(target)} ฿ แล้วค่ะ`, 'success');
}

async function zeroAccountBalance(id) {
  const acc = accounts.find(a => a.id === id);
  if (!acc) return;
  const cur = accountBalance(acc);
  if (cur === 0) return showToast('ยอดเงินเป็น 0.00 บาทอยู่แล้วค่ะ', 'info');
  const ok = await appConfirm(`ต้องการเคลียร์ยอดเงินของ “${acc.name}” ให้เป็น 0.00 บาท ใช่ไหมคะ?
(ประวัติรายการจะยังอยู่ครบ)`, 'เคลียร์ยอดเป็นศูนย์');
  if (!ok) return;
  acc.opening = Number(((Number(acc.opening) || 0) - cur).toFixed(2));
  saveAccounts();
  refreshEverything();
  showToast('เคลียร์ยอดเป็น 0.00 ฿ แล้วค่ะ', 'success');
}

async function clearAccountHistoryKeepBalance(id) {
  const acc = accounts.find(a => a.id === id);
  if (!acc) return;
  const cur = accountBalance(acc);
  const ok = await appConfirm(`ต้องการล้างประวัติในบัญชี “${acc.name}” โดยยังคงยอดเงินปัจจุบันไว้ที่ ${fmtMoney(cur)} บาท ใช่ไหมคะ?`, 'ล้างประวัติบัญชี');
  if (!ok) return;
  const keys = new Set(Array.isArray(acc.hiddenTxKeys) ? acc.hiddenTxKeys : []);
  transactions.forEach(t => {
    if (t.accountId === id || t.fromAccountId === id || t.toAccountId === id) keys.add(txFingerprint(t));
  });
  acc.hiddenTxKeys = [...keys];
  acc.opening = cur;
  saveAccounts();
  refreshEverything();
  showToast('ล้างประวัติบัญชีเรียบร้อยแล้วค่ะ', 'info');
}

async function editInvestmentGroupBalance(name) {
  const cur = getInvestmentGroupBalance(name);
  const raw = await appPrompt(`แก้ไขมูลค่าพอร์ตปัจจุบันของ “${name}” (บาท):`, String(cur), 'แก้ไขมูลค่าพอร์ตลงทุน', 'number');
  if (raw === null) return;
  const target = Number(String(raw).replace(/,/g, '').trim());
  if (!Number.isFinite(target) || target < 0) return showToast('กรุณากรอกตัวเลขที่ถูกต้องค่ะ', 'error');
  const st = investState[name] || { base: 0, hiddenKeys: [] };
  const delta = Number((target - cur).toFixed(2));
  st.base = Number(((Number(st.base) || 0) + delta).toFixed(2));
  investState[name] = st;
  saveInvestState();
  refreshEverything();
  showToast(`อัปเดตพอร์ต ${name} เป็น ${fmtMoney(target)} ฿ แล้วค่ะ`, 'success');
}

async function zeroInvestmentGroupBalance(name) {
  const cur = getInvestmentGroupBalance(name);
  if (cur === 0) return showToast('มูลค่าพอร์ตเป็น 0.00 บาทอยู่แล้วค่ะ', 'info');
  const ok = await appConfirm(`ต้องการเคลียร์ยอดลงทุน “${name}” ให้เป็น 0.00 บาท ใช่ไหมคะ?`, 'เคลียร์พอร์ตเป็นศูนย์');
  if (!ok) return;
  const st = investState[name] || { base: 0, hiddenKeys: [] };
  st.base = Number(((Number(st.base) || 0) - cur).toFixed(2));
  investState[name] = st;
  saveInvestState();
  refreshEverything();
  showToast('เคลียร์มูลค่าพอร์ตเป็น 0.00 ฿ แล้วค่ะ', 'success');
}

async function clearInvestmentGroupHistoryKeepBalance(name) {
  const cur = getInvestmentGroupBalance(name);
  const ok = await appConfirm(`ต้องการเคลียร์ประวัติของ “${name}” โดยยังคงมูลค่าปัจจุบันไว้ที่ ${fmtMoney(cur)} บาท ใช่ไหมคะ?`, 'ล้างประวัติพอร์ตลงทุน');
  if (!ok) return;
  const st = investState[name] || { base: 0, hiddenKeys: [] };
  const keys = new Set(Array.isArray(st.hiddenKeys) ? st.hiddenKeys : []);
  transactions.filter(t => t.type === 'ลงทุน' && t.category === name).forEach(t => keys.add(txFingerprint(t)));
  st.hiddenKeys = [...keys];
  st.base = cur;
  investState[name] = st;
  saveInvestState();
  refreshEverything();
  showToast('ล้างประวัติพอร์ตเรียบร้อยแล้วค่ะ', 'info');
}

async function addInvestmentGroupPrompt() {
  const name = await appPrompt('ชื่อกองทุนหรือสินทรัพย์ลงทุนใหม่ (เช่น กองทุนทองคำ, หุ้นต่างประเทศ):', '', 'เพิ่มกองทุนใหม่');
  if (!name || !name.trim()) return;
  const clean = name.trim();
  categoryGroups.investment = categoryGroups.investment || [];
  if (categoryGroups.investment.some(g => normalizeTerm(g.name) === normalizeTerm(clean))) {
    return showToast('มีชื่อกองทุนนี้อยู่แล้วค่ะ', 'error');
  }
  categoryGroups.investment.push({ name: clean, keywords: [clean] });
  saveCategoryGroups();
  refreshEverything();
  showToast(`เพิ่มกองทุน “${clean}” แล้วค่ะ`, 'success');
}

function openLiabilityEditor(id = '') {
  const p = installments.find(x => x.id === id);
  document.getElementById('liabilityModalTitle').textContent = p ? 'แก้ไขรายการผ่อนชำระ' : 'เพิ่มรายการผ่อนชำระ';
  document.getElementById('liabilityEditId').value = p ? p.id : '';
  document.getElementById('liabilityName').value = p ? p.name : '';
  document.getElementById('liabilityTotalInstallments').value = p ? p.totalInstallments : 12;
  document.getElementById('liabilityPaidCount').value = p ? p.paidCount : 0;
  document.getElementById('liabilityAmount').value = p ? p.regularAmount : '';
  document.getElementById('liabilityLastAmount').value = (p && p.lastAmount !== p.regularAmount) ? p.lastAmount : '';
  document.getElementById('liabilityDay').value = p ? p.dueDay : 25;
  document.getElementById('liabilityNextDue').value = p ? p.nextDueDate : localDateKey(new Date());
  document.getElementById('liabilityNote').value = p ? (p.note || '') : '';
  document.getElementById('liabilityModal').style.display = 'flex';
}
function closeLiabilityEditor() { document.getElementById('liabilityModal').style.display = 'none'; }
function saveLiability() {
  const id = document.getElementById('liabilityEditId').value;
  const name = document.getElementById('liabilityName').value.trim();
  const totalInstallments = Math.max(1, Number(document.getElementById('liabilityTotalInstallments').value) || 1);
  const paidCount = Math.min(totalInstallments, Math.max(0, Number(document.getElementById('liabilityPaidCount').value) || 0));
  const regularAmount = Number(document.getElementById('liabilityAmount').value);
  const lastRaw = document.getElementById('liabilityLastAmount').value;
  const lastAmount = lastRaw !== '' ? Number(lastRaw) : regularAmount;
  const dueDay = Number(document.getElementById('liabilityDay').value) || 25;
  const nextDueDate = document.getElementById('liabilityNextDue').value || localDateKey(new Date());
  const note = document.getElementById('liabilityNote').value.trim();

  if (!name || !Number.isFinite(regularAmount) || regularAmount <= 0) {
    return showToast('กรุณากรอกชื่อรายการผ่อนและค่างวดให้ถูกต้องค่ะ', 'error');
  }
  const payload = { name, totalInstallments, paidCount, regularAmount, lastAmount, dueDay, nextDueDate, note };
  if (id) {
    Object.assign(installments.find(x => x.id === id), payload);
  } else {
    installments.push({ id: 'inst-' + Date.now(), ...payload });
  }
  saveInstallments();
  closeLiabilityEditor();
  refreshEverything();
  showToast('บันทึกรายการผ่อนชำระเรียบร้อยค่ะ', 'success');
}

async function deleteInstallmentPlan(id) {
  const p = installments.find(x => x.id === id);
  if (!p) return;
  const ok = await appConfirm(`ต้องการลบรายการผ่อน “${p.name}” ออกจากระบบใช่ไหมคะ?`, 'ลบรายการผ่อนชำระ', true);
  if (!ok) return;
  installments = installments.filter(x => x.id !== id);
  saveInstallments();
  refreshEverything();
  showToast('ลบรายการผ่อนชำระแล้วค่ะ', 'info');
}

function openTransferEditor() {
  if (accounts.length < 2) {
    appAlert('ต้องมีบัญชีอย่างน้อย 2 บัญชีจึงจะโอนเงินระหว่างบัญชีได้ค่ะ กดเพิ่มบัญชีในหน้าทรัพย์สินก่อนนะคะ', 'มีบัญชีไม่พอสำหรับโอน');
    return;
  }
  fillAccountSelects();
  document.getElementById('transferFrom').value = accounts[0].id;
  document.getElementById('transferTo').value = accounts[1].id;
  document.getElementById('transferAmount').value = '';
  document.getElementById('transferDate').value = localDateKey(new Date());
  document.getElementById('transferNote').value = '';
  document.getElementById('transferModal').style.display = 'flex';
}
function closeTransferEditor() { document.getElementById('transferModal').style.display = 'none'; }
function saveTransfer() {
  const fromId = document.getElementById('transferFrom').value;
  const toId = document.getElementById('transferTo').value;
  const amount = Number(document.getElementById('transferAmount').value);
  const date = document.getElementById('transferDate').value || localDateKey(new Date());
  const category = document.getElementById('transferCategory').value || 'โอนระหว่างบัญชี';
  const note = document.getElementById('transferNote').value.trim();

  if (!fromId || !toId || fromId === toId) return showToast('กรุณาเลือกบัญชีต้นทางและปลายทางให้ต่างกันค่ะ', 'error');
  if (!Number.isFinite(amount) || amount <= 0) return showToast('กรุณากรอกจำนวนเงินโอนให้ถูกต้องค่ะ', 'error');

  transactions.push({
    id: 'tx-' + Date.now(),
    date,
    time: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
    type: 'โอน',
    category,
    fromAccountId: fromId,
    toAccountId: toId,
    note: note || `${accountLabel(fromId)} → ${accountLabel(toId)}`,
    amount: Number(amount.toFixed(2))
  });
  saveTransactions();
  closeTransferEditor();
  refreshEverything();
  showToast(`โอนเงิน ${fmtMoney(amount)} ฿ เรียบร้อยค่ะ`, 'success');
}

// ============================================================================
// 10. Backup, Restore, CSV Export & Settings
// ============================================================================
function renderOptionsPage() {
  const resInput = document.getElementById('fixedMonthlyReserve');
  if (resInput) resInput.value = fixedMonthlyReserve;

  const statsBox = document.getElementById('backupStatsBox');
  if (statsBox) {
    statsBox.innerHTML = `
      <div>• รายการบัญชีที่บันทึกไว้ทั้งหมด: <strong>${transactions.length}</strong> รายการ</div>
      <div>• จำนวนบัญชีเงินสด/ธนาคาร: <strong>${accounts.length}</strong> บัญชี</div>
      <div>• สัญญาผ่อนชำระ: <strong>${installments.length}</strong> รายการ</div>
      <div>• รายการจ่ายประจำ: <strong>${recurringBills.length}</strong> รายการ</div>
      <div>• เวอร์ชันแอป: <strong>v${APP_CONFIG.appVersion}</strong> (Offline-First)</div>
    `;
  }
  updatePinSettingsUI();
  renderQuickShortcutSettings();
  renderKeywordSettings();
}

function saveFixedReserveSetting() {
  const val = Number(document.getElementById('fixedMonthlyReserve').value) || 0;
  fixedMonthlyReserve = Math.max(0, Number(val.toFixed(2)));
  safeStorageSet(STORAGE_KEYS.fixedReserve, String(fixedMonthlyReserve));
  refreshEverything();
  showToast('บันทึกยอดเงินสำรองเรียบร้อยแล้วค่ะ', 'success');
}

function buildBackupPayloadObject() {
  return {
    app: 'PersonalWallet',
    version: APP_CONFIG.appVersion,
    exportedAt: new Date().toISOString(),
    data: {
      transactions,
      accounts,
      investState,
      installments,
      recurringBills,
      categoryGroups,
      fixedMonthlyReserve,
      quickShortcuts
    }
  };
}

async function shareOrDownloadBackupJSON() {
  const payload = buildBackupPayloadObject();
  const jsonStr = JSON.stringify(payload, null, 2);
  const filename = `PersonalWallet_Backup_${localDateKey(new Date())}.json`;

  try {
    const file = new File([jsonStr], filename, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: 'สำรองข้อมูล Personal Wallet',
        text: `ไฟล์สำรองข้อมูลการเงิน ณ วันที่ ${formatThaiDate(localDateKey(new Date()))}`,
        files: [file]
      });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }

  downloadBackupJSON();
}

function downloadBackupJSON() {
  const payload = buildBackupPayloadObject();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PersonalWallet_Backup_${localDateKey(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('บันทึกไฟล์สำรองข้อมูล JSON เรียบร้อยค่ะ', 'success');
}

function downloadTransactionsCSV() {
  const headers = ['วันที่', 'เวลา', 'ประเภท', 'หมวดหมู่', 'บัญชี', 'จำนวนเงิน', 'หมายเหตุ'];
  const rows = transactions.map(t => {
    const acc = t.type === 'โอน'
      ? `${accountLabel(t.fromAccountId)} -> ${accountLabel(t.toAccountId)}`
      : accountLabel(t.accountId);
    return [t.date, t.time || '', t.type, t.category, acc, Number(t.amount || 0).toFixed(2), t.note || '']
      .map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
  });
  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PersonalWallet_Transactions_${localDateKey(new Date())}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('ส่งออกไฟล์ CSV เรียบร้อยค่ะ', 'success');
}

function handleRestoreFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const d = parsed.data || parsed;
      if (!Array.isArray(d.transactions) || !Array.isArray(d.accounts)) {
        throw new Error('รูปแบบไฟล์ไม่ถูกต้อง');
      }
      const ok = await appConfirm(`พบข้อมูลสำรองจำนวน ${d.transactions.length} รายการ และ ${d.accounts.length} บัญชี
ต้องการกู้คืนทับข้อมูลปัจจุบันใช่ไหมคะ?`, 'ยืนยันกู้คืนข้อมูล');
      if (!ok) return;

      transactions = d.transactions;
      accounts = d.accounts;
      if (d.investState && typeof d.investState === 'object') investState = d.investState;
      if (Array.isArray(d.installments)) installments = d.installments;
      if (Array.isArray(d.recurringBills)) recurringBills = d.recurringBills;
      if (d.categoryGroups && typeof d.categoryGroups === 'object') categoryGroups = d.categoryGroups;
      if (d.fixedMonthlyReserve !== undefined) fixedMonthlyReserve = Number(d.fixedMonthlyReserve) || 0;
      if (d.quickShortcuts && typeof d.quickShortcuts === 'object') {
        quickShortcuts = loadQuickShortcutsFromObject(d.quickShortcuts);
        saveQuickShortcuts();
      }

      saveTransactions();
      saveAccounts();
      saveInvestState();
      saveInstallments();
      saveRecurringBills();
      saveCategoryGroups();
      safeStorageSet(STORAGE_KEYS.fixedReserve, String(fixedMonthlyReserve));
      safeStorageSet(STORAGE_KEYS.initialized, '1');
      safeStorageSet(STORAGE_KEYS.onboardingDone, '1');

      refreshEverything();
      showToast('กู้คืนข้อมูลทั้งหมดเรียบร้อยแล้วค่ะ!', 'success');
    } catch (err) {
      appAlert('ไม่สามารถกู้คืนไฟล์ได้: ' + err.message, 'ไฟล์สำรองไม่ถูกต้อง');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

async function resetToDefaultSeedData() {
  const ok = await appConfirm('คำเตือน: รายการบัญชี ยอดเงิน และข้อมูลทั้งหมดในเครื่องจะถูกลบออกทั้งหมดเพื่อเริ่มต้นใหม่ ยืนยันไหมคะ?', 'ล้างข้อมูลทั้งหมด', true);
  if (!ok) return;
  Object.values(STORAGE_KEYS).forEach(k => safeStorageRemove(k));
  seedInitialDataIfFirstRun();
  loadAllStateFromStorage();
  quickShortcuts = loadQuickShortcuts();
  refreshEverything();
  updatePinSettingsUI();
  showToast('ล้างข้อมูลทั้งหมดเรียบร้อยแล้วค่ะ', 'info');
  checkOnboardingIfNeeded();
}

// ============================================================================
// 11. Keyword Settings Management
// ============================================================================
function switchKeywordSubTab(groupKey) {
  activeKeywordSubTab = groupKey;
  openKeywordCatKey = '';
  document.querySelectorAll('#keywordSubTabs .sub-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-kw-tab') === groupKey);
  });
  renderKeywordSettings();
}

function toggleKeywordCatAccordion(catKey) {
  openKeywordCatKey = (openKeywordCatKey === catKey) ? '' : catKey;
  renderKeywordSettings();
}

function renderKeywordSettings() {
  const root = document.getElementById('keywordGroups');
  if (!root) return;
  const labels = {
    expense: 'รายจ่าย',
    income: 'รายรับ',
    investment: 'ออม / ลงทุน'
  };
  const group = activeKeywordSubTab || 'expense';
  const cats = categoryGroups[group] || [];
  const label = labels[group] || 'หมวดหมู่';

  const catListHtml = cats.map((cat, idx) => {
    const accKey = `${group}:${idx}`;
    const isOpen = openKeywordCatKey === accKey;
    const kwCount = (cat.keywords || []).length;
    return `
      <div class="cat-accordion-item">
        <div class="cat-accordion-head" onclick="toggleKeywordCatAccordion('${accKey}')">
          <strong>${escapeHTML(cat.name)}</strong>
          <div class="cat-accordion-meta">
            <span class="kw-count-pill">${kwCount} คำศัพท์</span>
            <span class="collapse-chev ${isOpen ? 'is-open' : ''}">▾</span>
          </div>
        </div>
        ${isOpen ? `
          <div class="cat-accordion-body">
            <div style="display:flex;justify-content:flex-end;margin-top:8px">
              <button class="danger-small" onclick="deleteCategoryItem('${group}',${idx})">ลบหมวดหมู่นี้</button>
            </div>
            <div class="keyword-add">
              <input id="kw_${group}_${idx}" type="text" placeholder="เพิ่มคำพูดเสียง เช่น กาแฟ, ชาเขียว">
              <button onclick="addKeyword('${group}',${idx})">+ คำศัพท์</button>
            </div>
            <div class="keyword-list">
              ${(cat.keywords || []).map(kw => `<span class="keyword-chip">${escapeHTML(kw)}<button onclick="removeKeyword('${group}',${idx},'${escapeHTML(kw).replace(/'/g, "\\'")}')">ลบ</button></span>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');

  root.innerHTML = `<section class="keyword-group" style="border-top:0;padding-top:4px">
    <div class="keyword-add" style="margin-bottom:10px">
      <input id="newCat_${group}" type="text" placeholder="เพิ่มหมวดหมู่${label}ใหม่...">
      <button onclick="addNewCategory('${group}')">+ หมวด</button>
    </div>
    ${catListHtml || '<div class="empty-msg">ยังไม่มีหมวดหมู่ในกลุ่มนี้ค่ะ</div>'}
  </section>`;
}

function addNewCategory(group) {
  const input = document.getElementById('newCat_' + group);
  const name = input?.value.trim();
  if (!name) return;
  categoryGroups[group] = categoryGroups[group] || [];
  if (categoryGroups[group].some(c => normalizeTerm(c.name) === normalizeTerm(name))) {
    return showToast('มีชื่อหมวดหมู่นี้อยู่แล้วค่ะ', 'error');
  }
  categoryGroups[group].push({ name, keywords: [name] });
  saveCategoryGroups();
  openKeywordCatKey = `${group}:${categoryGroups[group].length - 1}`;
  refreshEverything();
  showToast(`เพิ่มหมวดหมู่ “${name}” แล้วค่ะ`, 'success');
}

async function deleteCategoryItem(group, idx) {
  if ((categoryGroups[group] || []).length <= 1) return showToast('ต้องเหลืออย่างน้อย 1 หมวดหมู่ค่ะ', 'error');
  const ok = await appConfirm('ต้องการลบหมวดหมู่นี้ใช่ไหมคะ?', 'ลบหมวดหมู่', true);
  if (!ok) return;
  categoryGroups[group].splice(idx, 1);
  openKeywordCatKey = '';
  saveCategoryGroups();
  refreshEverything();
  showToast('ลบหมวดหมู่เรียบร้อยแล้วค่ะ', 'info');
}

function addKeyword(group, idx) {
  const input = document.getElementById(`kw_${group}_${idx}`);
  const word = input?.value.trim();
  if (!word) return;
  const cat = categoryGroups[group][idx];
  cat.keywords = cat.keywords || [];
  if (!cat.keywords.some(k => normalizeTerm(k) === normalizeTerm(word))) {
    cat.keywords.push(word);
    saveCategoryGroups();
    renderKeywordSettings();
    showToast(`เพิ่มคำศัพท์ “${word}” แล้วค่ะ`, 'success');
  }
}

function removeKeyword(group, idx, word) {
  const cat = categoryGroups[group][idx];
  cat.keywords = (cat.keywords || []).filter(k => k !== word);
  saveCategoryGroups();
  renderKeywordSettings();
}

// ============================================================================
// 12. Tab Navigation & Bootstrapping
// ============================================================================
function switchTab(tab) {
  const pages = {
    calc: 'pageCalc',
    calendar: 'pageCalendar',
    invest: 'pageInvest',
    sum: 'pageSummary',
    assets: 'pageAssets',
    options: 'pageOptions'
  };
  const tabs = {
    calc: 'tabCalc',
    calendar: 'tabCalendar',
    invest: 'tabInvest',
    sum: 'tabSum',
    assets: 'tabAssets',
    options: 'tabOptions'
  };
  Object.entries(pages).forEach(([k, id]) => {
    const el = document.getElementById(id);
    if (el) el.style.display = k === tab ? (k === 'calc' ? 'flex' : 'block') : 'none';
  });
  Object.entries(tabs).forEach(([k, id]) => {
    const el = document.getElementById(id);
    if (el) el.className = k === tab ? 'nav-tab active' : 'nav-tab';
  });

  if (tab === 'calendar') renderCalendar();
  if (tab === 'invest') renderInvestments();
  if (tab === 'sum') renderSummary();
  if (tab === 'assets') renderAssets();
  if (tab === 'options') renderOptionsPage();
}

function refreshEverything() {
  fillAccountSelects();
  refreshCategorySelect();
  refreshInvestmentSelect();
  renderDueAlerts();
  renderRecentHistory();
  renderBottomBar();
  renderSummary();
  renderInvestments();
  renderAssets();
  renderCalendar();
  renderOptionsPage();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

window.addEventListener('DOMContentLoaded', async () => {
  await restoreFromIndexedDBIfNeeded();
  seedInitialDataIfFirstRun();
  loadAllStateFromStorage();

  const todayStr = localDateKey(new Date());
  const txDateEl = document.getElementById('txDate');
  const invDateEl = document.getElementById('investDate');
  if (txDateEl) txDateEl.value = todayStr;
  if (invDateEl) invDateEl.value = todayStr;

  const recentSel = document.getElementById('recentHistoryCount');
  if (recentSel) recentSel.value = String(uiPreferences.recentCount);
  applyInitialCollapseStates();
  renderQuickShortcutBar();
  refreshEverything();
  registerServiceWorker();

  // Check PIN Lock first, then Onboarding if fresh install
  updatePinSettingsUI();
  if (/^\d{4}$/.test(safeStorageGet(STORAGE_KEYS.pinCode, ''))) {
    openPinOverlay('unlock');
  }
  checkOnboardingIfNeeded();
});
