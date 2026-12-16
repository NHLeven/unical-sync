/**
 * Generates a 1-click Bookmarklet that runs directly inside the student's logged-in
 * university portal tab (no password needed, bypasses CORS), extracts all schedule
 * & exam tables (including same-origin iframes), and opens UniCal Web App with the data.
 */
export function buildPortalBookmarklet(targetAppUrl) {
  const safeAppUrl = String(targetAppUrl || 'http://localhost:5173/').split('#')[0];

  // Self-contained vanilla JS function serialized into javascript:(...)()
  const runnerSource = `(function(){
    var APP_URL = ${JSON.stringify(safeAppUrl)};
    function norm(s){return (s||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().replace(/\\s+/g,' ').trim();}
    function collectDocs(win, out){
      try {
        if(!win || !win.document) return;
        out.push(win.document);
        var frames = win.document.querySelectorAll('iframe, frame');
        for(var i=0;i<frames.length;i++){
          try{ if(frames[i].contentWindow) collectDocs(frames[i].contentWindow, out); }catch(e){}
        }
      } catch(e){}
    }
    var docs = [];
    collectDocs(window, docs);
    var tables = [];
    var headings = [];
    var kw = /(ma mh|ma hp|ten mon|hoc phan|tin chi|lich hoc|tuan bat dau|tiet bd|tiet bat dau|so tiet|ngay thi|gio thi|phong thi|ca thi|thu|tuan|slot)/;
    docs.forEach(function(doc){
      var hs = doc.querySelectorAll('h1,h2,h3,.title');
      for(var h=0;h<Math.min(hs.length,6);h++){
        var ht = (hs[h].innerText||hs[h].textContent||'').replace(/\\s+/g,' ').trim();
        if(ht) headings.push(ht);
      }
      var els = doc.querySelectorAll('table');
      for(var i=0;i<els.length;i++){
        var rows = [];
        var trs = els[i].querySelectorAll('tr');
        for(var r=0;r<trs.length;r++){
          var cells = [];
          var tds = trs[r].querySelectorAll('th,td');
          for(var c=0;c<tds.length;c++){
            cells.push((tds[c].innerText||tds[c].textContent||'').replace(/\\s+/g,' ').trim());
          }
          if(cells.length>=3 && cells.some(Boolean)) rows.push(cells);
        }
        if(rows.length>=2){
          var headerSample = norm(rows.slice(0,3).map(function(x){return x.join(' ');}).join(' '));
          if(kw.test(headerSample)) tables.push(rows);
        }
      }
    });
    if(!tables.length){
      alert('UniCal Sync: Không tìm thấy bảng Lịch học / Kết quả ĐKHP / Lịch thi trên trang này. Hãy mở đúng mục Kết quả ĐKHP, Thời khóa biểu hoặc Lịch thi rồi bấm lại!');
      return;
    }
    var host = location.hostname || '';
    var portalType = /hcmus/i.test(host+location.href)?'HCMUS Portal':/fap\\.fpt/i.test(host)?'FPT FAP':/edusoft|qldt|daotao/i.test(host+location.href)?'Edusoft / QLDT':/uis\\./i.test(host)?'PSC UIS':/mybk|hcmut|hust|uit/i.test(host)?'Portal ĐHQG / Bách Khoa':'Portal Đại học';
    var payload = {
      source: 'bookmarklet',
      portalType: portalType,
      url: location.href,
      title: document.title || '',
      headingText: headings.join(' | ').slice(0, 300),
      extractedAt: new Date().toISOString(),
      rawTables: tables
    };
    var json = JSON.stringify(payload);
    try { navigator.clipboard && navigator.clipboard.writeText(json); } catch(e){}
    var bytes = new TextEncoder().encode(json);
    var bin = '';
    for(var i=0;i<bytes.length;i++) bin += String.fromCharCode(bytes[i]);
    var b64 = btoa(bin).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
    if(b64.length < 28000){
      var w = window.open(APP_URL + '#unical_payload=' + b64, '_blank');
      if(!w){
        prompt('Trình duyệt chặn mở tab mới. Dữ liệu đã copy sẵn (hoặc copy bên dưới) để dán vào UniCal Sync:', json);
      }
    } else {
      alert('UniCal Sync đã trích xuất ' + tables.length + ' bảng lịch và copy vào Clipboard! Hãy mở UniCal Sync và nhấn Dán (Ctrl+V).');
    }
  })();`;

  const compact = runnerSource
    .replace(/\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return `javascript:${encodeURIComponent(compact)}`;
}

/**
 * Decode a base64url-encoded `#unical_payload=...` hash sent by the Chrome Extension or Bookmarklet.
 */
export function decodeHashPayload(hashString) {
  if (!hashString) return null;
  const match = String(hashString).match(/unical_payload=([A-Za-z0-9\-_]+)/);
  if (!match) return null;
  try {
    let b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Encode a payload object into a base64url hash fragment (used by Extension/tests).
 */
export function encodeHashPayload(payload) {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
