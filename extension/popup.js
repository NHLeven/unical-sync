const STORAGE_KEY = 'unical_collected_payload';
const APP_URL_KEY = 'unical_app_url';

const currentHostEl = document.getElementById('currentHost');
const portalBadgeEl = document.getElementById('portalBadge');
const scanBtn = document.getElementById('scanBtn');
const clearBtn = document.getElementById('clearBtn');
const openAppBtn = document.getElementById('openAppBtn');
const copyJsonBtn = document.getElementById('copyJsonBtn');
const appUrlInput = document.getElementById('appUrlInput');
const statusBox = document.getElementById('statusBox');
const statTables = document.getElementById('statTables');
const statGrid = document.getElementById('statGrid');
const statPages = document.getElementById('statPages');

let collected = {
  source: 'chrome-extension',
  portalType: 'Portal Đại học',
  extractedAt: '',
  pages: [],
  rawTables: [],
  courses: [],
};

function showStatus(msg, kind = 'ok') {
  statusBox.textContent = msg;
  statusBox.className = `status ${kind}`;
}

function encodeBase64Url(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function renderStats() {
  statTables.textContent = String(collected.rawTables.length);
  statGrid.textContent = String(collected.courses.length);
  statPages.textContent = String(collected.pages.length);
  const hasData = collected.rawTables.length > 0 || collected.courses.length > 0;
  openAppBtn.disabled = !hasData;
  copyJsonBtn.disabled = !hasData;
  if (collected.portalType && hasData) {
    portalBadgeEl.textContent = collected.portalType;
  } else {
    portalBadgeEl.textContent = 'Sẵn sàng';
  }
}

async function loadState() {
  const stored = await chrome.storage.local.get([STORAGE_KEY, APP_URL_KEY]);
  if (stored[STORAGE_KEY]) {
    collected = stored[STORAGE_KEY];
  }
  if (stored[APP_URL_KEY]) {
    appUrlInput.value = stored[APP_URL_KEY];
  }
  renderStats();

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url) {
      const u = new URL(tab.url);
      currentHostEl.textContent = `${u.hostname}${u.pathname}`;
    } else {
      currentHostEl.textContent = 'Không xác định';
    }
  } catch {
    currentHostEl.textContent = 'Trang nội bộ trình duyệt';
  }
}

appUrlInput.addEventListener('change', async () => {
  await chrome.storage.local.set({ [APP_URL_KEY]: appUrlInput.value.trim() });
});

scanBtn.addEventListener('click', async () => {
  scanBtn.disabled = true;
  scanBtn.textContent = 'Đang quét bảng lịch…';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || /^(chrome|edge|about|chrome-extension):/.test(tab.url)) {
      showStatus('Hãy mở trang portal Thời khóa biểu hoặc Lịch thi của trường trước khi bấm Quét.', 'warn');
      return;
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js'],
    });

    const data = results?.[0]?.result;
    if (!data || (data.rawTables.length === 0 && data.courses.length === 0)) {
      showStatus(
        'Không tìm thấy bảng lịch học / lịch thi trên trang này. Đảm bảo trang đã tải xong bảng dữ liệu rồi thử lại.',
        'warn'
      );
      return;
    }

    // Merge into collected bucket (replace entries from the same URL to prevent duplicates)
    collected.portalType = data.portalType || collected.portalType;
    collected.extractedAt = data.extractedAt;
    if (!collected.pages.includes(data.url)) {
      collected.pages.push(data.url);
    }

    // Deduplicate identical matrices via signature
    const existingSigs = new Set(collected.rawTables.map((t) => JSON.stringify(t.slice(0, 3))));
    let addedTables = 0;
    for (const tbl of data.rawTables) {
      const sig = JSON.stringify(tbl.slice(0, 3));
      if (!existingSigs.has(sig)) {
        collected.rawTables.push(tbl);
        existingSigs.add(sig);
        addedTables += 1;
      }
    }

    if (data.courses.length > 0) {
      collected.courses.push(...data.courses);
    }

    await chrome.storage.local.set({ [STORAGE_KEY]: collected });
    renderStats();

    showStatus(
      `Đã quét thành công (${data.portalType}): +${addedTables} bảng dữ liệu, +${data.courses.length} ô lịch lưới. Bạn có thể chuyển sang trang Lịch thi để quét tiếp hoặc mở UniCal Web App ngay!`,
      'ok'
    );
  } catch (err) {
    showStatus(`Không thể đọc trang này: ${err.message}`, 'err');
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = 'Quét lịch học / lịch thi trang này';
  }
});

clearBtn.addEventListener('click', async () => {
  collected = {
    source: 'chrome-extension',
    portalType: 'Portal Đại học',
    extractedAt: '',
    pages: [],
    rawTables: [],
    courses: [],
  };
  await chrome.storage.local.remove(STORAGE_KEY);
  renderStats();
  showStatus('Đã xóa dữ liệu gom tạm.', 'ok');
});

openAppBtn.addEventListener('click', async () => {
  const baseUrl = (appUrlInput.value.trim() || 'https://nhleven.github.io/unical-sync/').split('#')[0];
  await chrome.storage.local.set({ [APP_URL_KEY]: baseUrl });

  const encoded = encodeBase64Url(collected);
  if (encoded.length < 30000) {
    await chrome.tabs.create({ url: `${baseUrl}#unical_payload=${encoded}` });
  } else {
    await navigator.clipboard.writeText(JSON.stringify(collected));
    await chrome.tabs.create({ url: baseUrl });
    showStatus('Dữ liệu khá lớn nên đã copy sẵn vào Clipboard — chỉ cần dán (Ctrl+V) trong UniCal Web App!', 'warn');
  }
});

copyJsonBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(collected, null, 2));
    showStatus('Đã copy dữ liệu JSON vào Clipboard! Mở UniCal Web App và nhấn Dán (Ctrl+V).', 'ok');
  } catch (err) {
    showStatus(`Lỗi copy Clipboard: ${err.message}`, 'err');
  }
});

loadState();
