import { COURSE_COLOR_ROTATION, DEFAULT_EXAM_COLOR_ID } from './presets.js';
import { parseVietnameseDate } from './scheduler.js';

/**
 * Strip Vietnamese diacritics for resilient header / keyword matching.
 */
export function normalizeVN(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

let idCounter = 1;
export function makeId(prefix = 'item') {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

/**
 * Assign consistent Google Calendar colorId per course code across multiple sessions.
 */
export function assignCourseColors(courses) {
  const codeToColor = new Map();
  let idx = 0;
  return courses.map((course) => {
    const key = normalizeVN(course.code || course.name || course.id);
    let colorId = course.colorId;
    if (!colorId) {
      if (codeToColor.has(key)) {
        colorId = codeToColor.get(key);
      } else {
        colorId = COURSE_COLOR_ROTATION[idx % COURSE_COLOR_ROTATION.length];
        codeToColor.set(key, colorId);
        idx += 1;
      }
    } else if (!codeToColor.has(key)) {
      codeToColor.set(key, colorId);
    }
    return { ...course, colorId };
  });
}

/**
 * Parse Vietnamese day-of-week strings into 2..8 (2=Mon .. 7=Sat, 8=Sun).
 */
export function parseDayOfWeek(raw) {
  const s = normalizeVN(raw);
  if (!s) return null;
  if (/chu nhat|\bcn\b|\bsun/.test(s)) return 8;
  if (/\bmon|\bthu\s*2|\bt2\b|^2$/.test(s)) return 2;
  if (/\btue|\bthu\s*3|\bt3\b|^3$/.test(s)) return 3;
  if (/\bwed|\bthu\s*4|\bt4\b|^4$/.test(s)) return 4;
  if (/\bthu(?!\s*\d)|\bthu\s*5|\bt5\b|^5$/.test(s)) return 5;
  if (/\bfri|\bthu\s*6|\bt6\b|^6$/.test(s)) return 6;
  if (/\bsat|\bthu\s*7|\bt7\b|^7$/.test(s)) return 7;
  const digit = s.match(/([2-8])/);
  return digit ? Number(digit[1]) : null;
}

/**
 * Parse period expressions such as:
 * "1-3", "Tiết 1 -> 3", "1,2,3", "123", "7 - 9", "Ca 2", "Slot 3"
 * Returns { startPeriod, numPeriods } or null.
 */
export function parsePeriodRange(raw, explicitNumPeriods = null) {
  const s = normalizeVN(raw);
  if (!s) return null;

  // "Ca 2" or "Slot 3" -> startPeriod = 2, numPeriods = 1
  const slotMatch = s.match(/(?:ca|slot)\s*(\d{1,2})/);
  if (slotMatch) {
    return {
      startPeriod: Number(slotMatch[1]),
      numPeriods: Math.max(1, parseInt(explicitNumPeriods, 10) || 1),
    };
  }

  // Range "1-3", "7 -> 9", "1..4", "tiet 4 den 6"
  const rangeMatch = s.match(/(\d{1,2})\s*(?:-|–|->|→|\.\.|den|to)\s*(\d{1,2})/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    if (start >= 1 && end >= start && end <= 20) {
      return { startPeriod: start, numPeriods: end - start + 1 };
    }
  }

  // Comma-separated list "1,2,3" or "7, 8, 9"
  const listParts = s.match(/\b\d{1,2}\b/g);
  if (listParts && listParts.length > 1) {
    const nums = listParts.map(Number).filter((n) => n >= 1 && n <= 20);
    if (nums.length >= 2) {
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      return { startPeriod: min, numPeriods: max - min + 1 };
    }
  }

  // Edusoft concatenated digits like "123" or "678" or "45"
  if (/^[1-9]{2,5}$/.test(s)) {
    const digits = s.split('').map(Number);
    let consecutive = true;
    for (let i = 1; i < digits.length; i += 1) {
      if (digits[i] !== digits[i - 1] + 1) consecutive = false;
    }
    if (consecutive) {
      return { startPeriod: digits[0], numPeriods: digits.length };
    }
  }

  // Single starting period
  const single = s.match(/(\d{1,2})/);
  if (single) {
    const start = Number(single[1]);
    if (start >= 1 && start <= 20) {
      return {
        startPeriod: start,
        numPeriods: Math.max(1, parseInt(explicitNumPeriods, 10) || 1),
      };
    }
  }

  return null;
}

/**
 * Classify table columns based on Vietnamese & English portal headers.
 */
function mapHeaderColumns(headers) {
  const cols = {};
  headers.forEach((rawH, idx) => {
    const h = normalizeVN(rawH);
    if (!h) return;

    if (cols.code === undefined && /(ma mh|ma hp|ma mon|ma hoc phan|course code|\bmh\b|\bcode\b)/.test(h)) {
      cols.code = idx;
    } else if (cols.name === undefined && /(ten mh|ten hp|ten mon|ten hoc phan|mon hoc|hoc phan|subject|course name)/.test(h)) {
      cols.name = idx;
    } else if (cols.credits === undefined && /(so tc|\bstc\b|tin chi|so tin chi|credits?|\btc\b)/.test(h)) {
      cols.credits = idx;
    } else if (cols.group === undefined && /(nhom|lop|to th|nmh|group|class)/.test(h)) {
      cols.group = idx;
    } else if (cols.day === undefined && /(thu|ngay trong tuan|day of week|\bday\b)/.test(h) && !/ngay thi|ngay bd|ngay kt/.test(h)) {
      cols.day = idx;
    } else if (cols.startPeriod === undefined && /(tiet bd|tiet bat dau|tiet hoc|\btbd\b|^tiet$|ca hoc|slot|khung tiet)/.test(h)) {
      cols.startPeriod = idx;
    } else if (cols.numPeriods === undefined && /(so tiet|\bst\b|so gio|periods?)/.test(h)) {
      cols.numPeriods = idx;
    } else if (cols.room === undefined && /(phong|dia diem|giang duong|room|location)/.test(h)) {
      cols.room = idx;
    } else if (cols.lecturer === undefined && /(giang vien|cbgd|giao vien|gv\b|lecturer|instructor)/.test(h)) {
      cols.lecturer = idx;
    } else if (cols.weeks === undefined && /(tuan|thoi gian hoc|ngay hoc|weeks?|thoi gian$)/.test(h) && !/ngay thi|gio thi/.test(h)) {
      cols.weeks = idx;
    } else if (cols.courseType === undefined && /(loai|hinh thuc hoc|lt\/th)/.test(h) && !/hinh thuc thi/.test(h)) {
      cols.courseType = idx;
    }

    // Exam-specific headers
    if (cols.examDate === undefined && /(ngay thi|exam date|ngay kiem tra)/.test(h)) {
      cols.examDate = idx;
    }
    if (cols.examTime === undefined && /(gio thi|gio bd|gio bat dau|bat dau thi|exam time|ca thi)/.test(h)) {
      cols.examTime = idx;
    }
    if (cols.examDuration === undefined && /(so phut|thoi luong|thoi gian lam bai|phut|duration)/.test(h)) {
      cols.examDuration = idx;
    }
    if (cols.examSeat === undefined && /(sbd|so bao danh|stt thi|vi tri|ghe|seat)/.test(h)) {
      cols.examSeat = idx;
    }
    if (cols.examFormat === undefined && /(hinh thuc thi|hinh thuc|ky thi|loai thi|format)/.test(h)) {
      cols.examFormat = idx;
    }
    if (cols.examSlot === undefined && /(ca thi|kip thi|dot thi|slot)/.test(h)) {
      cols.examSlot = idx;
    }
  });
  return cols;
}

/**
 * Parse a 2D matrix of rows (from HTML <table>, TSV copy-paste, or CSV)
 * into { courses, exams, detectedKind }.
 */
export function parseMatrixRows(matrix) {
  if (!Array.isArray(matrix) || matrix.length < 2) {
    return { courses: [], exams: [], detectedKind: 'unknown' };
  }

  // Find the header row (within first 5 rows) that yields the most column matches
  let bestHeaderIdx = 0;
  let bestCols = {};
  let bestScore = -1;
  const maxScan = Math.min(5, matrix.length - 1);
  for (let i = 0; i < maxScan; i += 1) {
    const mapped = mapHeaderColumns(matrix[i]);
    const score = Object.keys(mapped).length;
    if (score > bestScore) {
      bestScore = score;
      bestHeaderIdx = i;
      bestCols = mapped;
    }
  }

  if (bestScore < 2) {
    return { courses: [], exams: [], detectedKind: 'unknown' };
  }

  const isExamTable =
    bestCols.examDate !== undefined ||
    (bestCols.examTime !== undefined && bestCols.day === undefined);

  if (isExamTable) {
    const exams = [];
    for (let r = bestHeaderIdx + 1; r < matrix.length; r += 1) {
      const row = matrix[r];
      if (!row || row.every((cell) => !String(cell || '').trim())) continue;

      const get = (k) => (bestCols[k] !== undefined ? String(row[bestCols[k]] || '').trim() : '');
      const dateRaw = get('examDate');
      const parsedDate = parseVietnameseDate(dateRaw);
      const name = get('name') || get('code');
      if (!name && !parsedDate) continue;
      if (normalizeVN(name).startsWith('tong') || normalizeVN(get('code')).startsWith('tong')) continue;

      const timeRaw = get('examTime');
      const timeMatch = timeRaw.match(/(\d{1,2})\s*[:hH]\s*(\d{2})/);
      const startTime = timeMatch
        ? `${String(Number(timeMatch[1])).padStart(2, '0')}:${timeMatch[2]}`
        : '';

      const durMatch = get('examDuration').match(/(\d{2,3})/);
      const creditsNum = parseFloat(get('credits').replace(',', '.'));

      exams.push({
        id: makeId('exam'),
        code: get('code'),
        name: name || 'Môn thi',
        credits: Number.isFinite(creditsNum) && creditsNum > 0 ? creditsNum : 3,
        examType: /giua ky|gk/i.test(normalizeVN(get('examFormat'))) ? 'Giữa kỳ' : 'Cuối kỳ',
        date: parsedDate || dateRaw,
        startTime,
        durationMinutes: durMatch ? Number(durMatch[1]) : 0,
        room: get('room'),
        seatNumber: get('examSeat'),
        examSlot: get('examSlot') || (!startTime ? timeRaw : ''),
        format: get('examFormat') || 'Thi tập trung',
        colorId: DEFAULT_EXAM_COLOR_ID,
        enabled: true,
        notes: '',
      });
    }
    return { courses: [], exams, detectedKind: 'exam' };
  }

  // Class schedule table (supports merged-row inheritance for code/name/credits like Edusoft!)
  const courses = [];
  let prevCourseMeta = { code: '', name: '', credits: 3, group: '' };

  for (let r = bestHeaderIdx + 1; r < matrix.length; r += 1) {
    const row = matrix[r];
    if (!row || row.every((cell) => !String(cell || '').trim())) continue;

    const get = (k) => (bestCols[k] !== undefined ? String(row[bestCols[k]] || '').trim() : '');
    const rawCode = get('code');
    const rawName = get('name');
    const rawCredits = get('credits');
    const rawGroup = get('group');

    // Skip footer/summary rows
    const joinedNorm = normalizeVN(`${rawCode} ${rawName}`);
    if (/^(tong cong|tong so|ghi chu|total)/.test(joinedNorm)) continue;

    const code = rawCode || prevCourseMeta.code;
    const name = rawName || (rawCode ? rawCode : prevCourseMeta.name);
    const parsedCredits = parseFloat(rawCredits.replace(',', '.'));
    const credits =
      Number.isFinite(parsedCredits) && parsedCredits > 0
        ? parsedCredits
        : rawName
        ? 3
        : prevCourseMeta.credits;
    const group = rawGroup || (rawName ? '' : prevCourseMeta.group);

    if (rawName || rawCode) {
      prevCourseMeta = { code, name, credits, group };
    }

    const dayRaw = get('day');
    const dayOfWeek = parseDayOfWeek(dayRaw);
    const periodInfo = parsePeriodRange(get('startPeriod'), get('numPeriods'));

    if (!dayOfWeek && !periodInfo) continue;

    // Infer Lý thuyết vs Thực hành from column, group, room, or name
    const typeHints = normalizeVN(`${get('courseType')} ${group} ${name} ${get('room')}`);
    const isPractice = /(\bth\b|thuc hanh|thi nghiem|\blab\b|phong may|\bpm\d)/.test(typeHints);

    courses.push({
      id: makeId('course'),
      code,
      name: name || 'Môn học',
      group,
      credits,
      courseType: isPractice ? 'TH' : 'LT',
      dayOfWeek: dayOfWeek || 2,
      startPeriod: periodInfo?.startPeriod || 1,
      numPeriods: periodInfo?.numPeriods || 3,
      room: get('room'),
      lecturer: get('lecturer'),
      weeksRaw: get('weeks'),
      startDateOverride: '',
      colorId: '',
      enabled: true,
      notes: '',
    });
  }

  return {
    courses: assignCourseColors(courses),
    exams: [],
    detectedKind: courses.length > 0 ? 'schedule' : 'unknown',
  };
}

/**
 * Parse simple CSV/TSV text (handling quoted cells with commas/newlines).
 */
export function splitDelimitedText(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter((l) => l.trim());
  if (lines.length === 0) return [];

  // Detect tab vs semicolon vs comma delimiter
  const sample = lines.slice(0, 5).join('\n');
  const tabCount = (sample.match(/\t/g) || []).length;
  const semiCount = (sample.match(/;/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  const delim = tabCount >= Math.max(semiCount, commaCount) && tabCount > 0
    ? '\t'
    : semiCount > commaCount
    ? ';'
    : ',';

  if (delim === '\t') {
    return lines.map((line) => line.split('\t').map((c) => c.trim()));
  }

  // RFC-4180-like parser for CSV / semicolon CSV
  const rows = [];
  for (const line of lines) {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    rows.push(cells);
  }
  return rows;
}

/**
 * Parse HTML string (saved portal page or Edusoft/PSC .xls HTML export) into matrices.
 * Works both in browser (DOMParser) and Node (lightweight regex fallback for unit tests).
 */
export function extractTablesFromHtml(htmlString) {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(htmlString, 'text/html');
    const tables = Array.from(doc.querySelectorAll('table'));
    return tables.map((table) => {
      const rows = [];
      const trList = Array.from(table.querySelectorAll('tr'));
      trList.forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll('th, td')).map((cell) =>
          cell.textContent.replace(/\s+/g, ' ').trim()
        );
        if (cells.length > 0) rows.push(cells);
      });
      return rows;
    });
  }

  // Lightweight fallback for Node.js tests without DOMParser
  const tables = [];
  const tableMatches = htmlString.match(/<table[\s\S]*?<\/table>/gi) || [];
  for (const tHtml of tableMatches) {
    const rows = [];
    const trMatches = tHtml.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    for (const tr of trMatches) {
      const cellMatches = tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || [];
      const cells = cellMatches.map((cell) =>
        cell
          .replace(/<br\s*\/?>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/&lt;/gi, '<')
          .replace(/&gt;/gi, '>')
          .replace(/\s+/g, ' ')
          .trim()
      );
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) tables.push(rows);
  }
  return tables;
}

/**
 * Master entry point: parses JSON (from Chrome Extension/Bookmarklet), HTML, CSV, or pasted table text.
 */
export function parsePortalInput(rawInput) {
  if (!rawInput) {
    return { courses: [], exams: [], warnings: ['Chưa có dữ liệu đầu vào.'], source: 'empty' };
  }

  // Already a parsed payload object (e.g. via Chrome Extension / postMessage)
  if (typeof rawInput === 'object') {
    return normalizeIncomingPayload(rawInput);
  }

  const trimmed = String(rawInput).trim();
  if (!trimmed) {
    return { courses: [], exams: [], warnings: ['Nội dung trống.'], source: 'empty' };
  }

  // 1. JSON string (from Bookmarklet / Extension / Export)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return normalizeIncomingPayload(parsed);
    } catch {
      // Not valid JSON, continue to HTML/text parsers
    }
  }

  // 2. HTML markup (saved portal page or Edusoft/PSC .xls HTML table)
  if (/<table[\s>]|<tr[\s>]|<td[\s>]/i.test(trimmed)) {
    const tables = extractTablesFromHtml(trimmed);
    const allCourses = [];
    const allExams = [];
    for (const matrix of tables) {
      const res = parseMatrixRows(matrix);
      allCourses.push(...res.courses);
      allExams.push(...res.exams);
    }
    if (allCourses.length > 0 || allExams.length > 0) {
      return {
        courses: assignCourseColors(allCourses),
        exams: allExams,
        warnings: [],
        source: 'html',
      };
    }
  }

  // 3. Copy-pasted portal table (TSV) or CSV
  const matrix = splitDelimitedText(trimmed);
  const matrixResult = parseMatrixRows(matrix);
  if (matrixResult.courses.length > 0 || matrixResult.exams.length > 0) {
    return {
      courses: matrixResult.courses,
      exams: matrixResult.exams,
      warnings: [],
      source: 'table_text',
    };
  }

  return {
    courses: [],
    exams: [],
    warnings: [
      'Không nhận diện được cột tiêu đề chuẩn (Mã MH, Tên môn học, Thứ, Tiết bắt đầu, Số tiết, hoặc Ngày thi). Hãy copy kèm cả dòng tiêu đề bảng từ portal hoặc dùng Extension / Bookmarklet.',
    ],
    source: 'unrecognized',
  };
}

function normalizeIncomingPayload(payload) {
  const courses = [];
  const exams = [];

  if (Array.isArray(payload)) {
    // Could be an array of course objects
    payload.forEach((item) => {
      if (item.date || item.examDate) exams.push(normalizeExamObject(item));
      else courses.push(normalizeCourseObject(item));
    });
  } else if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.courses)) {
      payload.courses.forEach((c) => courses.push(normalizeCourseObject(c)));
    }
    if (Array.isArray(payload.exams)) {
      payload.exams.forEach((e) => exams.push(normalizeExamObject(e)));
    }
    // Also parse rawTables if extension sent raw DOM matrices
    if (Array.isArray(payload.rawTables)) {
      payload.rawTables.forEach((matrix) => {
        const res = parseMatrixRows(matrix);
        courses.push(...res.courses);
        exams.push(...res.exams);
      });
    }
  }

  // Deduplicate exact identical course entries (common if both structured & rawTables exist)
  const seenCourse = new Set();
  const dedupedCourses = [];
  for (const c of courses) {
    const key = `${normalizeVN(c.code)}|${normalizeVN(c.name)}|${c.dayOfWeek}|${c.startPeriod}|${c.numPeriods}|${normalizeVN(c.room)}`;
    if (!seenCourse.has(key)) {
      seenCourse.add(key);
      dedupedCourses.push(c);
    }
  }

  const seenExam = new Set();
  const dedupedExams = [];
  for (const e of exams) {
    const key = `${normalizeVN(e.code)}|${normalizeVN(e.name)}|${e.date}|${e.startTime}`;
    if (!seenExam.has(key)) {
      seenExam.add(key);
      dedupedExams.push(e);
    }
  }

  return {
    courses: assignCourseColors(dedupedCourses),
    exams: dedupedExams,
    warnings: [],
    source: payload.source || 'extension',
    portalMeta: {
      portalType: payload.portalType || 'Portal đại học',
      url: payload.url || '',
      extractedAt: payload.extractedAt || '',
    },
  };
}

function normalizeCourseObject(c) {
  const day = typeof c.dayOfWeek === 'number' ? c.dayOfWeek : parseDayOfWeek(c.dayOfWeek || c.day) || 2;
  const periodInfo =
    c.startPeriod && c.numPeriods
      ? { startPeriod: Number(c.startPeriod), numPeriods: Number(c.numPeriods) }
      : parsePeriodRange(c.periods || c.startPeriod, c.numPeriods) || { startPeriod: 1, numPeriods: 3 };

  return {
    id: c.id || makeId('course'),
    code: String(c.code || '').trim(),
    name: String(c.name || 'Môn học').trim(),
    group: String(c.group || '').trim(),
    credits: Math.max(0.5, Number(c.credits) || 3),
    courseType: String(c.courseType || 'LT').toUpperCase() === 'TH' ? 'TH' : 'LT',
    dayOfWeek: day,
    startPeriod: periodInfo.startPeriod,
    numPeriods: periodInfo.numPeriods,
    room: String(c.room || '').trim(),
    lecturer: String(c.lecturer || '').trim(),
    weeksRaw: String(c.weeksRaw ?? c.weeks ?? '').trim(),
    startDateOverride: String(c.startDateOverride || '').trim(),
    colorId: c.colorId ? String(c.colorId) : '',
    enabled: c.enabled !== false,
    notes: String(c.notes || '').trim(),
  };
}

function normalizeExamObject(e) {
  return {
    id: e.id || makeId('exam'),
    code: String(e.code || '').trim(),
    name: String(e.name || 'Môn thi').trim(),
    credits: Math.max(0.5, Number(e.credits) || 3),
    examType: String(e.examType || 'Cuối kỳ').trim(),
    date: parseVietnameseDate(e.date || e.examDate) || String(e.date || '').trim(),
    startTime: String(e.startTime || '').trim(),
    durationMinutes: parseInt(e.durationMinutes, 10) || 0,
    room: String(e.room || '').trim(),
    seatNumber: String(e.seatNumber || '').trim(),
    examSlot: String(e.examSlot || '').trim(),
    format: String(e.format || 'Thi tập trung').trim(),
    colorId: e.colorId ? String(e.colorId) : DEFAULT_EXAM_COLOR_ID,
    enabled: e.enabled !== false,
    notes: String(e.notes || '').trim(),
  };
}

/**
 * Realistic Vietnamese university semester sample (both class schedule + final exam schedule)
 * demonstrating Edusoft week masks, multi-session courses, LT/TH credit-period math, and exams.
 */
export const DEMO_PORTAL_DATA = {
  source: 'demo',
  portalType: 'Mẫu tổng hợp Portal ĐH Việt Nam',
  courses: assignCourseColors([
    {
      id: 'demo_c1',
      code: 'IT003',
      name: 'Cấu trúc dữ liệu và Giải thuật',
      group: 'L01',
      credits: 3,
      courseType: 'LT',
      dayOfWeek: 2,
      startPeriod: 1,
      numPeriods: 3,
      room: 'B4-302',
      lecturer: 'TS. Nguyễn Minh Quân',
      weeksRaw: '123456789012345',
      colorId: '7',
      enabled: true,
      notes: '',
    },
    {
      id: 'demo_c2',
      code: 'IT003-TH',
      name: 'Cấu trúc dữ liệu và Giải thuật (TH)',
      group: 'L01.1',
      credits: 1,
      courseType: 'TH',
      dayOfWeek: 4,
      startPeriod: 6,
      numPeriods: 3,
      room: 'PM-B204',
      lecturer: 'ThS. Trần Gia Huy',
      weeksRaw: '', // Auto-calculated: 1 TC TH × 30 tiết ÷ 3 tiết/tuần = 10 tuần
      colorId: '7',
      enabled: true,
      notes: 'Thực hành phòng máy — tự tính 10 tuần từ 1 tín chỉ TH',
    },
    {
      id: 'demo_c3',
      code: 'SE104',
      name: 'Nhập môn Công nghệ phần mềm',
      group: 'L02',
      credits: 4,
      courseType: 'LT',
      dayOfWeek: 3,
      startPeriod: 2,
      numPeriods: 4,
      room: 'C1-205',
      lecturer: 'PGS.TS. Lê Thanh Thảo',
      weeksRaw: '', // Auto-calculated: 4 TC × 15 tiết ÷ 4 tiết/tuần = 15 tuần
      colorId: '2',
      enabled: true,
      notes: '',
    },
    {
      id: 'demo_c4',
      code: 'MA005',
      name: 'Xác suất Thống kê',
      group: 'L04',
      credits: 3,
      courseType: 'LT',
      dayOfWeek: 5,
      startPeriod: 1,
      numPeriods: 3,
      room: 'A2-108',
      lecturer: 'TS. Phạm Quốc Bảo',
      weeksRaw: '12345--8901234567', // Nghỉ 2 tuần lễ (tuần 6-7)
      colorId: '6',
      enabled: true,
      notes: 'Có chuỗi tuần nghỉ lễ (tuần 6–7)',
    },
    {
      id: 'demo_c5',
      code: 'NT106',
      name: 'Lập trình mạng căn bản',
      group: 'L01',
      credits: 3,
      courseType: 'LT',
      dayOfWeek: 6,
      startPeriod: 6,
      numPeriods: 3,
      room: 'E3-401',
      lecturer: 'ThS. Võ Hoàng Nam',
      weeksRaw: 'Tuần 1-15',
      colorId: '9',
      enabled: true,
      notes: '',
    },
    {
      id: 'demo_c6',
      code: 'SS008',
      name: 'Tư tưởng Hồ Chí Minh',
      group: 'L08',
      credits: 2,
      courseType: 'LT',
      dayOfWeek: 7,
      startPeriod: 4,
      numPeriods: 2,
      room: 'Hội trường A',
      lecturer: 'TS. Đặng Thu Hà',
      weeksRaw: '', // Auto-calculated: 2 TC × 15 tiết ÷ 2 tiết/tuần = 15 tuần
      colorId: '10',
      enabled: true,
      notes: '',
    },
  ]),
  exams: [
    {
      id: 'demo_e1',
      code: 'IT003',
      name: 'Cấu trúc dữ liệu và Giải thuật',
      credits: 4,
      examType: 'Cuối kỳ',
      date: '2027-05-10',
      startTime: '07:30',
      durationMinutes: 90,
      room: 'C204',
      seatNumber: 'SBD 042',
      examSlot: 'Ca 1',
      format: 'Tự luận (không tài liệu)',
      colorId: DEFAULT_EXAM_COLOR_ID,
      enabled: true,
      notes: 'Mang theo thẻ sinh viên và bút xanh',
    },
    {
      id: 'demo_e2',
      code: 'MA005',
      name: 'Xác suất Thống kê',
      credits: 3,
      examType: 'Cuối kỳ',
      date: '2027-05-13',
      startTime: '13:30',
      durationMinutes: 90,
      room: 'A105',
      seatNumber: 'SBD 118',
      examSlot: 'Ca 3',
      format: 'Tự luận (được dùng bảng tra)',
      colorId: DEFAULT_EXAM_COLOR_ID,
      enabled: true,
      notes: 'Mang máy tính bỏ túi và bảng phân phối chuẩn',
    },
    {
      id: 'demo_e3',
      code: 'SE104',
      name: 'Nhập môn Công nghệ phần mềm',
      credits: 4,
      examType: 'Cuối kỳ',
      date: '2027-05-17',
      startTime: '09:30',
      durationMinutes: 120,
      room: 'B301',
      seatNumber: 'SBD 019',
      examSlot: 'Ca 2',
      format: 'Bảo vệ đồ án & Trắc nghiệm',
      colorId: DEFAULT_EXAM_COLOR_ID,
      enabled: true,
      notes: '',
    },
    {
      id: 'demo_e4',
      code: 'NT106',
      name: 'Lập trình mạng căn bản',
      credits: 3,
      examType: 'Cuối kỳ',
      date: '2027-05-20',
      startTime: '07:30',
      durationMinutes: 90,
      room: 'PM-B204',
      seatNumber: 'Máy 24',
      examSlot: 'Ca 1',
      format: 'Thi thực hành phòng máy',
      colorId: DEFAULT_EXAM_COLOR_ID,
      enabled: true,
      notes: '',
    },
  ],
};
