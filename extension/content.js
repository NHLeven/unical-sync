/**
 * UniCal Sync — Portal DOM Extractor (injected on-demand via activeTab + scripting)
 * Supports Edusoft / EdusoftWeb, PSC UIS, QLDT, FPT FAP, MyBK/UIT/HUST, and generic VN portals.
 * Never reads passwords or cookies; only extracts visible schedule & exam tables.
 */
(() => {
  function norm(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function collectAccessibleDocs(win, out = []) {
    try {
      if (!win || !win.document) return out;
      out.push(win.document);
      const frames = win.document.querySelectorAll('iframe, frame');
      for (const frame of frames) {
        try {
          if (frame.contentWindow) collectAccessibleDocs(frame.contentWindow, out);
        } catch {
          // Cross-origin iframe ignored safely
        }
      }
    } catch {
      // Ignore restricted windows
    }
    return out;
  }

  /**
   * Expand HTML <table> into a clean 2D text matrix while honoring rowspan & colspan
   * (crucial for Edusoft / PSC UIS merged multi-session course rows).
   */
  function tableToMatrix(table) {
    const trs = Array.from(table.querySelectorAll(':scope > thead > tr, :scope > tbody > tr, :scope > tr'));
    const matrix = [];
    const spanMap = new Map(); // "r,c" -> { text }

    trs.forEach((tr, rIdx) => {
      const row = [];
      let cIdx = 0;
      const cells = Array.from(tr.querySelectorAll(':scope > th, :scope > td'));

      const fillOccupied = () => {
        while (spanMap.has(`${rIdx},${cIdx}`)) {
          row.push(spanMap.get(`${rIdx},${cIdx}`));
          spanMap.delete(`${rIdx},${cIdx}`);
          cIdx += 1;
        }
      };

      for (const cell of cells) {
        fillOccupied();
        const text = (cell.innerText || cell.textContent || '')
          .replace(/\s+/g, ' ')
          .trim();
        const rowspan = Math.max(1, parseInt(cell.getAttribute('rowspan') || '1', 10));
        const colspan = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10));

        for (let cc = 0; cc < colspan; cc += 1) {
          row.push(text);
          if (rowspan > 1) {
            for (let rr = 1; rr < rowspan; rr += 1) {
              spanMap.set(`${rIdx + rr},${cIdx + cc}`, text);
            }
          }
        }
        cIdx += colspan;
      }
      fillOccupied();
      if (row.some(Boolean)) matrix.push(row);
    });

    return matrix;
  }

  /**
   * Also extract visual weekly timetable grids (e.g., Edusoft grid or FPT FAP Mon..Sun x Slot 1..8)
   * where columns are weekdays and rows are Tiết/Slot with rowspan = numPeriods.
   */
  function extractVisualGridCourses(table) {
    const courses = [];
    const trs = Array.from(table.querySelectorAll('tr'));
    if (trs.length < 4) return courses;

    // Identify weekday column mapping from header row
    const headerCells = Array.from(trs[0].querySelectorAll('th, td')).map((c) => norm(c.innerText || c.textContent));
    const colToDay = new Map();
    headerCells.forEach((h, idx) => {
      if (/thu\s*2|\bmon\b|\bt2\b/.test(h)) colToDay.set(idx, 2);
      else if (/thu\s*3|\btue\b|\bt3\b/.test(h)) colToDay.set(idx, 3);
      else if (/thu\s*4|\bwed\b|\bt4\b/.test(h)) colToDay.set(idx, 4);
      else if (/thu\s*5|\bthu\b|\bt5\b/.test(h)) colToDay.set(idx, 5);
      else if (/thu\s*6|\bfri\b|\bt6\b/.test(h)) colToDay.set(idx, 6);
      else if (/thu\s*7|\bsat\b|\bt7\b/.test(h)) colToDay.set(idx, 7);
      else if (/chu nhat|\bsun\b|\bcn\b/.test(h)) colToDay.set(idx, 8);
    });

    if (colToDay.size < 5) return courses;

    const occupied = new Set();
    for (let r = 1; r < trs.length; r += 1) {
      const cells = Array.from(trs[r].querySelectorAll('th, td'));
      const firstText = norm(cells[0]?.innerText || cells[0]?.textContent || '');
      const periodMatch = firstText.match(/(?:tiet|slot|ca)\s*(\d{1,2})|^(\d{1,2})$/);
      const rowPeriod = periodMatch ? Number(periodMatch[1] || periodMatch[2]) : r;

      let colIdx = 0;
      for (const cell of cells) {
        while (occupied.has(`${r},${colIdx}`)) colIdx += 1;
        const rowspan = Math.max(1, parseInt(cell.getAttribute('rowspan') || '1', 10));
        const colspan = Math.max(1, parseInt(cell.getAttribute('colspan') || '1', 10));

        for (let rr = 0; rr < rowspan; rr += 1) {
          for (let cc = 0; cc < colspan; cc += 1) {
            if (rr > 0 || cc > 0) occupied.add(`${r + rr},${colIdx + cc}`);
          }
        }

        const dayOfWeek = colToDay.get(colIdx);
        const rawText = (cell.innerText || cell.textContent || '').trim();
        if (dayOfWeek && rawText.length >= 4 && !/^[-–—\s]+$/.test(rawText)) {
          const lines = rawText.split(/\n+/).map((l) => l.trim()).filter(Boolean);
          const roomMatch = rawText.match(/(?:ph[oò]ng|p\.|at|room)\s*[:.]?\s*([A-Z0-9._-]{2,15})/i);
          const codeMatch = rawText.match(/\b([A-Z]{2,5}\d{3,5}[A-Z0-9.-]*)\b/);
          const creditsMatch = rawText.match(/(\d+(?:[.,]\d+)?)\s*(?:tc|t[ií]n\s*ch[iỉ])/i);
          const gvMatch = rawText.match(/(?:gv|gi[aả]ng vi[eê]n|cbgd)\s*[:.]?\s*([^\n]+)/i);

          courses.push({
            code: codeMatch ? codeMatch[1] : '',
            name: lines[0].replace(codeMatch ? codeMatch[1] : '', '').replace(/^[-–:\s]+/, '').trim() || lines[0],
            credits: creditsMatch ? parseFloat(creditsMatch[1].replace(',', '.')) : 3,
            dayOfWeek,
            startPeriod: rowPeriod,
            numPeriods: rowspan,
            room: roomMatch ? roomMatch[1] : '',
            lecturer: gvMatch ? gvMatch[1].trim() : '',
            weeksRaw: '',
          });
        }
        colIdx += colspan;
      }
    }

    return courses;
  }

  function detectPortalType(url, title) {
    const hay = `${url} ${title}`.toLowerCase();
    if (/hcmus/.test(hay)) return 'HCMUS Portal';
    if (/fap\.fpt/.test(hay)) return 'FPT FAP';
    if (/edusoft|aqtech|daotao|qldt/.test(hay)) return 'Edusoft / QLDT';
    if (/uis\.|psc/.test(hay)) return 'PSC UIS';
    if (/mybk|hcmut/.test(hay)) return 'HCMUT MyBK';
    if (/hust|ctt/.test(hay)) return 'HUST CTT';
    if (/uit\.edu|student\.uit|uel/.test(hay)) return 'ĐHQG TP.HCM';
    if (/tdtu/.test(hay)) return 'TDTU Portal';
    return 'Portal Đại học';
  }

  const docs = collectAccessibleDocs(window, []);
  const rawTables = [];
  const gridCourses = [];
  const headings = [];

  const scheduleHeaderRegex =
    /(ma mh|ma hp|ma mon|ten mon|hoc phan|tin chi|\bstc\b|lich hoc|tuan bat dau|tiet bd|tiet bat dau|so tiet|ngay thi|gio thi|phong thi|ca thi|hinh thuc thi|so bao danh|tuan hoc|thu)/;

  let detectedExamTables = 0;
  let detectedScheduleTables = 0;

  docs.forEach((doc) => {
    Array.from(doc.querySelectorAll('h1, h2, h3'))
      .slice(0, 6)
      .forEach((hEl) => {
        const txt = (hEl.innerText || hEl.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt) headings.push(txt);
      });

    const tables = Array.from(doc.querySelectorAll('table'));
    for (const table of tables) {
      // Skip tiny layout tables
      if (table.querySelectorAll('tr').length < 2) continue;

      // Try visual grid extraction first (Edusoft weekly view / FPT FAP)
      const visual = extractVisualGridCourses(table);
      if (visual.length > 0) {
        gridCourses.push(...visual);
        detectedScheduleTables += 1;
        continue;
      }

      const matrix = tableToMatrix(table);
      if (matrix.length < 2) continue;

      const headerSample = norm(
        matrix
          .slice(0, 4)
          .map((r) => r.join(' '))
          .join(' ')
      );
      if (scheduleHeaderRegex.test(headerSample)) {
        rawTables.push(matrix);
        if (/(ngay thi|gio thi|ca thi|phong thi|so bao danh)/.test(headerSample)) {
          detectedExamTables += 1;
        } else {
          detectedScheduleTables += 1;
        }
      }
    }
  });

  return {
    source: 'chrome-extension',
    portalType: detectPortalType(window.location.href, document.title),
    url: window.location.href,
    title: document.title,
    headingText: headings.join(' | ').slice(0, 300),
    extractedAt: new Date().toISOString(),
    rawTables,
    courses: gridCourses,
    summary: {
      tablesCount: rawTables.length,
      gridCoursesCount: gridCourses.length,
      detectedScheduleTables,
      detectedExamTables,
    },
  };
})();
