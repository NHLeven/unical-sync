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
 * Assign consistent Google Calendar colorId per course code across multiple sessions (LT & TH share color).
 */
export function assignCourseColors(courses) {
  const codeToColor = new Map();
  let idx = 0;
  return courses.map((course) => {
    const baseCode = String(course.code || '').replace(/-TH$/i, '');
    const key = normalizeVN(baseCode || course.name || course.id);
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
 * "1-3", "1-2.5", "3.5-5", "8.5-10", "Tiết 1 -> 3", "1,2,3", "123", "Ca 2", "Slot 3"
 * Returns { startPeriod, numPeriods } or null (supports 0.5 fractional periods).
 */
export function parsePeriodRange(raw, explicitNumPeriods = null) {
  const s = normalizeVN(raw);
  if (!s) return null;

  // "Ca 2" or "Slot 3" -> startPeriod = 2, numPeriods = 1
  const slotMatch = s.match(/(?:ca|slot)\s*(\d{1,2})/);
  if (slotMatch) {
    return {
      startPeriod: Number(slotMatch[1]),
      numPeriods: Math.max(0.5, parseFloat(String(explicitNumPeriods || '1').replace(',', '.')) || 1),
    };
  }

  // Range "1-3", "1-2.5", "3.5-5", "8.5-10", "7 -> 9", "1..4", "tiet 4 den 6"
  const rangeMatch = s.match(
    /(\d{1,2}(?:[.,]\d+)?)\s*(?:-|–|->|→|\.\.|den|to)\s*(\d{1,2}(?:[.,]\d+)?)/
  );
  if (rangeMatch) {
    const start = parseFloat(rangeMatch[1].replace(',', '.'));
    const end = parseFloat(rangeMatch[2].replace(',', '.'));
    if (start >= 1 && end >= start && end <= 20) {
      return {
        startPeriod: Math.round(start * 2) / 2,
        numPeriods: Math.round((end - start + 1) * 2) / 2,
      };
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

  // Single starting period (integer or half-period)
  const single = s.match(/(\d{1,2}(?:[.,]\d+)?)/);
  if (single) {
    const start = parseFloat(single[1].replace(',', '.'));
    if (start >= 1 && start <= 20) {
      const expNum = parseFloat(String(explicitNumPeriods || '1').replace(',', '.'));
      return {
        startPeriod: Math.round(start * 2) / 2,
        numPeriods: Math.max(0.5, Number.isFinite(expNum) && expNum > 0 ? Math.round(expNum * 2) / 2 : 1),
      };
    }
  }

  return null;
}

/**
 * Parse HCMUS campus + room notation such as:
 * "cs2:E106", "P.cs2:PM_B4-2_5.2", "cs1:F102", "P.cs1:I23"
 */
export function parseCampusAndRoom(rawRoom) {
  const cleaned = String(rawRoom || '')
    .trim()
    .replace(/^[-–:\s]+/, '')
    .replace(/^(?:P\.|Phòng\s+)/i, '')
    .trim();

  if (!cleaned) {
    return { campus: '', room: '', rawRoomCode: '' };
  }

  const csMatch = cleaned.match(/^cs\s*([12])\s*[:\-]\s*(.+)$/i);
  if (csMatch) {
    const campusNum = csMatch[1];
    const campus = `cs${campusNum}`;
    const roomCode = csMatch[2].trim();
    return {
      campus,
      room: `${roomCode} (CS${campusNum})`,
      rawRoomCode: roomCode,
    };
  }

  return {
    campus: '',
    room: cleaned,
    rawRoomCode: cleaned,
  };
}

/**
 * Parse HCMUS combined "Lịch Học" column expressions:
 * Examples from portal.hcmus.edu.vn:
 * - "T2(1-5)-P.cs2:E106"
 * - "T4(1-2.5)-P.cs2:PM_D202"
 * - "T5(8.5-10)-P.cs2:PM_B4-2_5.2"
 * - "T4(3.5-5)-P.cs2:PM_D202"
 * - "CN(1-4)-P.cs1:F102"
 * - Multi-session in one cell: "T2(1-3)-P.cs1:F102; T5(1-3)-P.cs1:F102"
 */
export function parseHcmusScheduleCell(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return [];

  const sessions = [];
  const regex =
    /(T[2-8]|Th[ứu]\s*[2-8]|CN|Ch[ủu]\s*nh[ậa]t)\s*\(\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:-|–|->|→)\s*(\d{1,2}(?:[.,]\d+)?)\s*\)(?:\s*[-–]?\s*(?:P\.?|Ph[òo]ng\s*)?([^;,\n]+?))?(?=(?:\s*[;,\n]\s*|\s+(?:T[2-8]|Th[ứu]\s*[2-8]|CN|Ch[ủu]\s*nh[ậa]t)\s*\(|$))/gi;

  let match;
  while ((match = regex.exec(text)) !== null) {
    const dayOfWeek = parseDayOfWeek(match[1]);
    const start = parseFloat(match[2].replace(',', '.'));
    const end = parseFloat(match[3].replace(',', '.'));
    if (!dayOfWeek || !Number.isFinite(start) || !Number.isFinite(end) || end < start) continue;

    const startPeriod = Math.round(start * 2) / 2;
    const numPeriods = Math.round((end - start + 1) * 2) / 2;
    const roomInfo = parseCampusAndRoom(match[4] || '');

    sessions.push({
      dayOfWeek,
      startPeriod,
      numPeriods,
      campus: roomInfo.campus,
      room: roomInfo.room,
      rawRoomCode: roomInfo.rawRoomCode,
    });
  }

  return sessions;
}

/**
 * Infer accurate HCMUS credits when the portal table ("Kết quả ĐKHP") omits the STC column.
 * - Practice (TH) row of a split course (e.g. 2.5 periods/week): 1 TC
 * - Political / General 30-period courses (BAA00102 KTCT, BAA00103 CNXHKH, BAA00104 LS Đảng,
 *   BAA00003 TTHCM, BAA00004 Pháp luật đại cương): 2 TC (30 tiết LT)
 * - Other LT courses: 2 TC if <= 2 periods/week, else 3 TC (45 tiết LT)
 */
export function inferHcmusCredits({ code = '', name = '', courseType = 'LT', numPeriods = 3 }) {
  if (String(courseType).toUpperCase() === 'TH') {
    return 1;
  }
  const cNorm = normalizeVN(code);
  const nNorm = normalizeVN(name);
  if (
    /^(baa00102|baa00103|baa00104|baa00003|baa00004)$/.test(cNorm) ||
    /(kinh te chinh tri|chu nghia xa hoi khoa hoc|lich su dang|tu tuong ho chi minh|phap luat dai cuong)/.test(
      nNorm
    )
  ) {
    return 2;
  }
  if (Number(numPeriods) <= 2) {
    return 2;
  }
  return 3;
}

/**
 * Extract semester title from HCMUS page header if present, e.g.:
 * "Kết Quả Đăng Ký Học Phần 26-27/HK1" -> "HK1 2026–2027"
 */
export function detectHcmusSemesterHeading(rawText) {
  const s = String(rawText || '');
  const m1 = s.match(/(\d{2})\s*-\s*(\d{2})\s*\/\s*HK\s*([123])/i);
  if (m1) {
    return `HK${m1[3]} 20${m1[1]}–20${m1[2]}`;
  }
  const m2 = s.match(/Năm\s*Học\s*:\s*(\d{2})\s*-\s*(\d{2})[\s\S]{0,40}?Học\s*Kỳ\s*:\s*([123])/i);
  if (m2) {
    return `HK${m2[3]} 20${m2[1]}–20${m2[2]}`;
  }
  return '';
}

/**
 * Classify table columns based on Vietnamese & English portal headers (including HCMUS columns).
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
    } else if (cols.regType === undefined && /(loai dk|loai dang ky)/.test(h)) {
      // HCMUS "Loại ĐK" column — keep separate so it never shadows "Loại" (LT/TH)!
      cols.regType = idx;
    } else if (
      cols.combinedSchedule === undefined &&
      /(^lich hoc$|lich hoc|thoi khoa bieu|\btkb\b)/.test(h)
    ) {
      // HCMUS combined "Lịch Học" column e.g. T2(1-5)-P.cs2:E106
      cols.combinedSchedule = idx;
    } else if (
      cols.startWeekDate === undefined &&
      /(tuan bat dau|tuan bd|ngay bat dau|ngay bd|ngay dau tuan|bat dau hoc)/.test(h)
    ) {
      // HCMUS "Tuần bắt đầu" column e.g. 28/09/2026
      cols.startWeekDate = idx;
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
    } else if (cols.weeks === undefined && /(tuan|thoi gian hoc|ngay hoc|weeks?|thoi gian$)/.test(h) && !/ngay thi|gio thi|bat dau/.test(h)) {
      cols.weeks = idx;
    } else if (
      cols.courseType === undefined &&
      /(^loai$|loai hoc phan|hinh thuc hoc|lt\/th)/.test(h) &&
      !/hinh thuc thi|loai dk|loai dang ky|loai thi/.test(h)
    ) {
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
 * Split a single pasted matrix into multiple sub-tables when a student copies an entire
 * portal page containing two tables with different column counts (such as HCMUS's
 * "Danh sách môn học đã được duyệt" + "Danh sách môn học đã đăng ký").
 */
export function splitIntoSubMatrices(matrix) {
  if (!Array.isArray(matrix) || matrix.length === 0) return [];
  const headerIndices = [];
  for (let i = 0; i < matrix.length; i += 1) {
    const mapped = mapHeaderColumns(matrix[i]);
    const hasCoreIdentity = mapped.code !== undefined || mapped.name !== undefined;
    const hasScheduleOrExam =
      mapped.combinedSchedule !== undefined ||
      mapped.day !== undefined ||
      mapped.startPeriod !== undefined ||
      mapped.examDate !== undefined;
    if (hasCoreIdentity && hasScheduleOrExam && Object.keys(mapped).length >= 3) {
      headerIndices.push(i);
    }
  }

  if (headerIndices.length <= 1) {
    return [matrix];
  }

  const subMatrices = [];
  for (let h = 0; h < headerIndices.length; h += 1) {
    const start = headerIndices[h];
    const end = h + 1 < headerIndices.length ? headerIndices[h + 1] : matrix.length;
    const slice = matrix.slice(start, end);
    if (slice.length >= 2) subMatrices.push(slice);
  }
  return subMatrices;
}

/**
 * Smart deduplication & merging across multiple portal tables on the same page.
 * Crucial for HCMUS where Table 1 ("đã được duyệt") lacks `Tuần bắt đầu` and `Loại`,
 * while Table 2 ("đã đăng ký") has full `Tuần bắt đầu`, `Loại` (LT/TH), and separate groups.
 */
export function dedupeAndMergeCourses(courses) {
  const byKey = new Map();
  const order = [];

  for (const c of courses) {
    const roomKey = normalizeVN(c.rawRoomCode || String(c.room || '').replace(/\(cs[12]\)/gi, ''));
    const key = `${normalizeVN(c.code || c.name)}|${c.dayOfWeek}|${c.startPeriod}|${c.numPeriods}|${roomKey}`;

    if (!byKey.has(key)) {
      byKey.set(key, { ...c });
      order.push(key);
    } else {
      const prev = byKey.get(key);
      // Prefer richer fields (e.g. Table 2's startDateOverride, weeksRaw, non-slashed group, explicit TH/LT)
      const pickGroup =
        prev.group && prev.group.includes('/') && c.group && !c.group.includes('/')
          ? c.group
          : prev.group || c.group;

      byKey.set(key, {
        ...prev,
        name: prev.name && prev.name !== prev.code ? prev.name : c.name || prev.name,
        group: pickGroup,
        courseType: c.courseType === 'TH' || prev.courseType === 'TH' ? 'TH' : prev.courseType || c.courseType,
        credits: prev.creditsExplicit ? prev.credits : c.credits || prev.credits,
        creditsExplicit: Boolean(prev.creditsExplicit || c.creditsExplicit),
        campus: prev.campus || c.campus || '',
        room: (prev.room && prev.room.length >= (c.room || '').length ? prev.room : c.room) || '',
        rawRoomCode: prev.rawRoomCode || c.rawRoomCode || '',
        lecturer: prev.lecturer || c.lecturer || '',
        weeksRaw: prev.weeksRaw || c.weeksRaw || '',
        startDateOverride: prev.startDateOverride || c.startDateOverride || '',
        notes: prev.notes || c.notes || '',
      });
    }
  }

  return order.map((k) => byKey.get(k));
}

/**
 * Parse a 2D matrix of rows (from HTML <table>, TSV copy-paste, or CSV)
 * into { courses, exams, detectedKind, isHcmusTable }.
 */
export function parseMatrixRows(matrix, options = {}) {
  if (!Array.isArray(matrix) || matrix.length < 2) {
    return { courses: [], exams: [], detectedKind: 'unknown', isHcmusTable: false };
  }

  // Find the header row (within first 6 rows) that yields the most column matches
  let bestHeaderIdx = 0;
  let bestCols = {};
  let bestScore = -1;
  const maxScan = Math.min(6, matrix.length - 1);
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
    return { courses: [], exams: [], detectedKind: 'unknown', isHcmusTable: false };
  }

  const isHcmusTable =
    Boolean(options.portalMode === 'hcmus') ||
    bestCols.combinedSchedule !== undefined ||
    bestCols.startWeekDate !== undefined ||
    bestCols.regType !== undefined;

  const isExamTable =
    bestCols.examDate !== undefined ||
    (bestCols.examTime !== undefined && bestCols.day === undefined && bestCols.combinedSchedule === undefined);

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
      const timeMatch = timeRaw.match(/(\d{1,2})\s*[:hHgG]\s*(\d{2})?/);
      const startTime = timeMatch
        ? `${String(Number(timeMatch[1])).padStart(2, '0')}:${String(Number(timeMatch[2] || 0)).padStart(2, '0')}`
        : '';

      const durMatch = get('examDuration').match(/(\d{2,3})/);
      const creditsNum = parseFloat(get('credits').replace(',', '.'));
      const roomParsed = parseCampusAndRoom(get('room'));

      exams.push({
        id: makeId('exam'),
        code: get('code'),
        name: name || 'Môn thi',
        credits: Number.isFinite(creditsNum) && creditsNum > 0 ? creditsNum : 3,
        examType: /giua ky|gk/i.test(normalizeVN(get('examFormat'))) ? 'Giữa kỳ' : 'Cuối kỳ',
        date: parsedDate || dateRaw,
        startTime,
        durationMinutes: durMatch ? Number(durMatch[1]) : 0,
        room: roomParsed.room || get('room'),
        seatNumber: get('examSeat'),
        examSlot: get('examSlot') || (!startTime ? timeRaw : ''),
        format: get('examFormat') || 'Thi tập trung',
        colorId: DEFAULT_EXAM_COLOR_ID,
        enabled: true,
        notes: '',
      });
    }
    return { courses: [], exams, detectedKind: 'exam', isHcmusTable };
  }

  // Class schedule table (supports both standard separate columns AND HCMUS combined "Lịch Học")
  const courses = [];
  let prevCourseMeta = { code: '', name: '', credits: 3, creditsExplicit: false, group: '' };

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

    // If this row has a combinedSchedule column (HCMUS) and the schedule cell is empty (e.g. BAA00030), skip!
    if (bestCols.combinedSchedule !== undefined && !get('combinedSchedule')) {
      continue;
    }

    const code = rawCode || prevCourseMeta.code;
    const name = rawName || (rawCode ? rawCode : prevCourseMeta.name);
    const parsedCredits = parseFloat(rawCredits.replace(',', '.'));
    const hasExplicitCredits = Number.isFinite(parsedCredits) && parsedCredits > 0;
    const group = rawGroup || (rawName ? '' : prevCourseMeta.group);
    const startWeekYmd = parseVietnameseDate(get('startWeekDate')) || '';

    // Branch A: HCMUS combined "Lịch Học" column (can contain 1 or multiple sessions in one cell)
    if (bestCols.combinedSchedule !== undefined) {
      const combinedSessions = parseHcmusScheduleCell(get('combinedSchedule'));
      if (combinedSessions.length === 0) continue;

      for (const sess of combinedSessions) {
        const typeHints = normalizeVN(`${get('courseType')} ${sess.rawRoomCode} ${name}`);
        const isPractice =
          normalizeVN(get('courseType')) === 'th' ||
          /(\bth\b|thuc hanh|thi nghiem|\blab\b|phong may|^pm[_-])/i.test(typeHints);
        const courseType = isPractice ? 'TH' : 'LT';

        const credits = hasExplicitCredits
          ? parsedCredits
          : inferHcmusCredits({
              code,
              name,
              courseType,
              numPeriods: sess.numPeriods,
            });

        // At HCMUS, a 1-TC TH lab with 2.5 periods/week runs 10 sessions (25 periods, weeks 1-10 from its Tuần bắt đầu)
        const defaultHcmusThWeeks =
          !get('weeks') && !hasExplicitCredits && courseType === 'TH' && sess.numPeriods === 2.5
            ? '1-10'
            : get('weeks');

        courses.push({
          id: makeId('course'),
          code,
          name: name || 'Môn học',
          group,
          credits,
          creditsExplicit: hasExplicitCredits,
          courseType,
          dayOfWeek: sess.dayOfWeek,
          startPeriod: sess.startPeriod,
          numPeriods: sess.numPeriods,
          campus: sess.campus,
          room: sess.room || get('room'),
          rawRoomCode: sess.rawRoomCode,
          lecturer: get('lecturer'),
          weeksRaw: defaultHcmusThWeeks,
          startDateOverride: startWeekYmd,
          colorId: '',
          enabled: true,
          notes: '',
        });
      }
      continue;
    }

    // Branch B: Separate Thứ / Tiết BĐ / Số tiết / Phòng columns (Edusoft, PSC UIS, QLDT, FPT, etc.)
    const credits = hasExplicitCredits
      ? parsedCredits
      : rawName
      ? 3
      : prevCourseMeta.credits;

    if (rawName || rawCode) {
      prevCourseMeta = { code, name, credits, creditsExplicit: hasExplicitCredits, group };
    }

    const dayRaw = get('day');
    const dayOfWeek = parseDayOfWeek(dayRaw);
    const periodInfo = parsePeriodRange(get('startPeriod'), get('numPeriods'));

    if (!dayOfWeek && !periodInfo) continue;

    const roomInfo = parseCampusAndRoom(get('room'));
    const typeHints = normalizeVN(`${get('courseType')} ${group} ${name} ${get('room')}`);
    const isPractice = /(\bth\b|thuc hanh|thi nghiem|\blab\b|phong may|\bpm\d|\bpm[_-])/.test(typeHints);

    courses.push({
      id: makeId('course'),
      code,
      name: name || 'Môn học',
      group,
      credits:
        !hasExplicitCredits && (isHcmusTable || roomInfo.campus)
          ? inferHcmusCredits({
              code,
              name,
              courseType: isPractice ? 'TH' : 'LT',
              numPeriods: periodInfo?.numPeriods || 3,
            })
          : credits,
      creditsExplicit: hasExplicitCredits,
      courseType: isPractice ? 'TH' : 'LT',
      dayOfWeek: dayOfWeek || 2,
      startPeriod: periodInfo?.startPeriod || 1,
      numPeriods: periodInfo?.numPeriods || 3,
      campus: roomInfo.campus,
      room: roomInfo.room,
      rawRoomCode: roomInfo.rawRoomCode,
      lecturer: get('lecturer'),
      weeksRaw: get('weeks'),
      startDateOverride: startWeekYmd,
      colorId: '',
      enabled: true,
      notes: '',
    });
  }

  const mergedCourses = dedupeAndMergeCourses(courses);

  return {
    courses: assignCourseColors(mergedCourses),
    exams: [],
    detectedKind: mergedCourses.length > 0 ? 'schedule' : 'unknown',
    isHcmusTable: isHcmusTable || mergedCourses.some((c) => Boolean(c.campus)),
  };
}

/**
 * Summarize HCMUS-specific metadata (campus cs1/cs2, earliest Tuần bắt đầu, semester name)
 * so the app can auto-configure preset & semester start date on import.
 */
function buildDetectedPortalMeta(courses, rawText = '', baseMeta = {}, options = {}) {
  const cs1Count = courses.filter((c) => c.campus === 'cs1').length;
  const cs2Count = courses.filter((c) => c.campus === 'cs2').length;
  const hasHcmusUrl = /hcmus\.edu\.vn/i.test(baseMeta.url || '');
  const isHcmus =
    options.portalMode === 'hcmus' ||
    Boolean(baseMeta.isHcmus) ||
    hasHcmusUrl ||
    cs1Count > 0 ||
    cs2Count > 0;

  let detectedCampus = options.defaultCampus || '';
  if (cs2Count > 0 || cs1Count > 0) {
    detectedCampus = cs1Count > cs2Count ? 'cs1' : 'cs2';
  } else if (isHcmus && !detectedCampus) {
    detectedCampus = 'cs2';
  }

  const startDates = courses
    .map((c) => c.startDateOverride)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d || ''))
    .sort();
  const earliestStartDate = startDates[0] || '';
  const detectedSemesterName =
    baseMeta.detectedSemesterName || detectHcmusSemesterHeading(rawText) || '';

  return {
    portalType: isHcmus
      ? `HCMUS Portal (${detectedCampus === 'cs1' ? 'CS1 Nguyễn Văn Cừ' : 'CS2 Linh Trung'})`
      : baseMeta.portalType || 'Portal đại học',
    url: baseMeta.url || '',
    extractedAt: baseMeta.extractedAt || '',
    isHcmus,
    detectedCampus,
    earliestStartDate,
    detectedSemesterName,
  };
}

/**
 * Parse simple CSV/TSV text (handling quoted cells with commas/newlines).
 */
export function splitDelimitedText(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter((l) => l.trim());
  if (lines.length === 0) return [];

  const sample = lines.slice(0, 10).join('\n');
  const tabCount = (sample.match(/\t/g) || []).length;
  const semiCount = (sample.match(/;/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;
  const delim =
    tabCount >= Math.max(semiCount, commaCount) && tabCount > 0
      ? '\t'
      : semiCount > commaCount && semiCount > 1
      ? ';'
      : ',';

  if (delim === '\t') {
    return lines.map((line) => line.split('\t').map((c) => c.trim()));
  }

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
 * Supports `options = { portalMode: 'auto' | 'hcmus', defaultCampus: 'cs2' | 'cs1' }`.
 */
export function parsePortalInput(rawInput, options = {}) {
  if (!rawInput) {
    return { courses: [], exams: [], warnings: ['Chưa có dữ liệu đầu vào.'], source: 'empty' };
  }

  if (typeof rawInput === 'object') {
    return normalizeIncomingPayload(rawInput, options);
  }

  const trimmed = String(rawInput).trim();
  if (!trimmed) {
    return { courses: [], exams: [], warnings: ['Nội dung trống.'], source: 'empty' };
  }

  // 1. JSON string (from Bookmarklet / Extension / Export)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return normalizeIncomingPayload(parsed, options);
    } catch {
      // Not valid JSON, continue to HTML/text parsers
    }
  }

  // 2. HTML markup (saved portal page or Edusoft/PSC/HCMUS HTML table)
  if (/<table[\s>]|<tr[\s>]|<td[\s>]/i.test(trimmed)) {
    const tables = extractTablesFromHtml(trimmed);
    const allCourses = [];
    const allExams = [];
    let anyHcmus = options.portalMode === 'hcmus';
    for (const matrix of tables) {
      const res = parseMatrixRows(matrix, options);
      allCourses.push(...res.courses);
      allExams.push(...res.exams);
      if (res.isHcmusTable) anyHcmus = true;
    }
    const mergedCourses = assignCourseColors(dedupeAndMergeCourses(allCourses));
    if (mergedCourses.length > 0 || allExams.length > 0) {
      return {
        courses: mergedCourses,
        exams: allExams,
        warnings: [],
        source: 'html',
        portalMeta: buildDetectedPortalMeta(
          mergedCourses,
          trimmed,
          { isHcmus: anyHcmus },
          options
        ),
      };
    }
  }

  // 3. Copy-pasted portal table (TSV) or CSV — supports multi-table paste (e.g. HCMUS Ctrl+A)
  const fullMatrix = splitDelimitedText(trimmed);
  const subMatrices = splitIntoSubMatrices(fullMatrix);
  const allCourses = [];
  const allExams = [];
  let anyHcmus = options.portalMode === 'hcmus';

  for (const sub of subMatrices) {
    const res = parseMatrixRows(sub, options);
    allCourses.push(...res.courses);
    allExams.push(...res.exams);
    if (res.isHcmusTable) anyHcmus = true;
  }

  // Fallback: standalone lines of HCMUS Lịch Học expressions pasted without headers
  if (allCourses.length === 0 && allExams.length === 0 && options.portalMode === 'hcmus') {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
    lines.forEach((line, idx) => {
      const sessions = parseHcmusScheduleCell(line);
      sessions.forEach((sess) => {
        const prefix = line.split(/T[2-8]\s*\(|CN\s*\(/i)[0]?.trim() || `Môn HCMUS ${idx + 1}`;
        const codeMatch = prefix.match(/\b([A-Z]{3}\d{5})\b/);
        const dateMatch = line.match(/\b(\d{1,2}\/\d{1,2}\/\d{4})\b/);
        const isTh = /(\bth\b|pm[_-])/i.test(normalizeVN(`${prefix} ${sess.rawRoomCode}`));
        allCourses.push({
          id: makeId('course'),
          code: codeMatch ? codeMatch[1] : '',
          name: prefix.replace(codeMatch ? codeMatch[1] : '', '').trim() || prefix,
          group: '',
          credits: isTh ? 1 : inferHcmusCredits({ code: codeMatch?.[1] || '', name: prefix, courseType: 'LT', numPeriods: sess.numPeriods }),
          courseType: isTh ? 'TH' : 'LT',
          dayOfWeek: sess.dayOfWeek,
          startPeriod: sess.startPeriod,
          numPeriods: sess.numPeriods,
          campus: sess.campus || options.defaultCampus || 'cs2',
          room: sess.room,
          rawRoomCode: sess.rawRoomCode,
          lecturer: '',
          weeksRaw: isTh && sess.numPeriods === 2.5 ? '1-10' : '',
          startDateOverride: dateMatch ? parseVietnameseDate(dateMatch[1]) || '' : '',
          colorId: '',
          enabled: true,
          notes: '',
        });
      });
    });
  }

  const mergedCourses = assignCourseColors(dedupeAndMergeCourses(allCourses));
  if (mergedCourses.length > 0 || allExams.length > 0) {
    return {
      courses: mergedCourses,
      exams: allExams,
      warnings: [],
      source: 'table_text',
      portalMeta: buildDetectedPortalMeta(
        mergedCourses,
        trimmed,
        { isHcmus: anyHcmus },
        options
      ),
    };
  }

  return {
    courses: [],
    exams: [],
    warnings: [
      options.portalMode === 'hcmus'
        ? 'Không nhận diện được bảng Kết quả ĐKHP HCMUS. Hãy bôi đen copy kèm cả dòng tiêu đề (Mã MH, Tên Môn Học, Lớp/Nhóm, Loại, Lịch Học, Tuần bắt đầu) hoặc dùng Bookmarklet / Extension trên trang portal.hcmus.edu.vn.'
        : 'Không nhận diện được cột tiêu đề chuẩn (Mã MH, Tên môn học, Lịch Học / Thứ, Tiết bắt đầu, Số tiết, hoặc Ngày thi). Hãy copy kèm cả dòng tiêu đề bảng từ portal hoặc dùng Extension / Bookmarklet.',
    ],
    source: 'unrecognized',
  };
}

function normalizeIncomingPayload(payload, options = {}) {
  const courses = [];
  const exams = [];
  let anyHcmus = options.portalMode === 'hcmus' || /hcmus/i.test(`${payload?.url || ''} ${payload?.portalType || ''}`);

  if (Array.isArray(payload)) {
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
    if (Array.isArray(payload.rawTables)) {
      payload.rawTables.forEach((matrix) => {
        const subMatrices = splitIntoSubMatrices(matrix);
        subMatrices.forEach((sub) => {
          const res = parseMatrixRows(sub, options);
          courses.push(...res.courses);
          exams.push(...res.exams);
          if (res.isHcmusTable) anyHcmus = true;
        });
      });
    }
  }

  const dedupedCourses = dedupeAndMergeCourses(courses);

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
    portalMeta: buildDetectedPortalMeta(
      dedupedCourses,
      `${payload.title || ''} ${payload.headingText || ''}`,
      {
        portalType: payload.portalType || 'Portal đại học',
        url: payload.url || '',
        extractedAt: payload.extractedAt || '',
        isHcmus: anyHcmus,
      },
      options
    ),
  };
}

function normalizeCourseObject(c) {
  const day = typeof c.dayOfWeek === 'number' ? c.dayOfWeek : parseDayOfWeek(c.dayOfWeek || c.day) || 2;
  const periodInfo =
    c.startPeriod && c.numPeriods
      ? { startPeriod: Number(c.startPeriod), numPeriods: Number(c.numPeriods) }
      : parsePeriodRange(c.periods || c.startPeriod, c.numPeriods) || { startPeriod: 1, numPeriods: 3 };
  const roomInfo = parseCampusAndRoom(c.room || '');

  return {
    id: c.id || makeId('course'),
    code: String(c.code || '').trim(),
    name: String(c.name || 'Môn học').trim(),
    group: String(c.group || '').trim(),
    credits: Math.max(0.5, Number(c.credits) || 3),
    creditsExplicit: Boolean(c.creditsExplicit),
    courseType: String(c.courseType || 'LT').toUpperCase() === 'TH' ? 'TH' : 'LT',
    dayOfWeek: day,
    startPeriod: periodInfo.startPeriod,
    numPeriods: periodInfo.numPeriods,
    campus: c.campus || roomInfo.campus || '',
    room: String(c.room || roomInfo.room || '').trim(),
    rawRoomCode: c.rawRoomCode || roomInfo.rawRoomCode || '',
    lecturer: String(c.lecturer || '').trim(),
    weeksRaw: String(c.weeksRaw ?? c.weeks ?? '').trim(),
    startDateOverride: parseVietnameseDate(c.startDateOverride) || String(c.startDateOverride || '').trim(),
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
 * Exact HCMUS "Kết Quả Đăng Ký Học Phần 26-27/HK1" TSV sample matching portal.hcmus.edu.vn
 */
export const HCMUS_SAMPLE_TSV = [
  'Kết Quả Đăng Ký Học Phần 26-27/HK1',
  'Mã MH\tTên Môn Học\tLớp/Nhóm\tLoại ĐK\tLoại\tLịch Học\tTuần bắt đầu',
  'BAA00102\tKinh tế chính trị Mác - Lênin\t25TTH1\t\tLT\tT2(1-5)-P.cs2:E106\t07/12/2026',
  'BAA00103\tChủ nghĩa xã hội khoa học\t25CVL1\t\tLT\tT2(6-9)-P.cs2:E105\t28/09/2026',
  'BAA00104\tLịch sử Đảng Cộng sản Việt Nam\t25ICD1\t\tLT\tT7(1-4)-P.cs2:E105\t28/09/2026',
  'CSC10003\tPhương pháp lập trình hướng đối tượng\t25CTT2\t\tLT\tT7(6-9)-P.cs2:E201\t28/09/2026',
  'CSC10003\tPhương pháp lập trình hướng đối tượng\t25CTT2A\t\tTH\tT4(1-2.5)-P.cs2:PM_D202\t12/10/2026',
  'CSC10008\tMạng máy tính\t25CTT2\t\tLT\tT4(6-9)-P.cs2:D107\t28/09/2026',
  'MTH00044\tXác suất thống kê\t25CTT2\t\tLT\tT3(1-4)-P.cs2:G201\t28/09/2026',
  'MTH00044\tXác suất thống kê\t25CTT2A\t\tTH\tT5(8.5-10)-P.cs2:PM_B4-2_5.2\t12/10/2026',
  'MTH00050\tToán học tổ hợp\t25CTT2\t\tLT\tT5(1-4)-P.cs2:F306\t28/09/2026',
  'MTH00050\tToán học tổ hợp\t25CTT2A\t\tTH\tT4(3.5-5)-P.cs2:PM_D202\t12/10/2026',
  'PHY00002\tVật lý đại cương 2 (Điện từ - Quang)\t25CTT2\t\tLT\tT6(1-4)-P.cs2:E107\t28/09/2026',
].join('\n');

/**
 * Realistic Vietnamese university semester sample (general multi-portal demo)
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
      weeksRaw: '',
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
      weeksRaw: '',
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
      weeksRaw: '12345--8901234567',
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
      weeksRaw: '',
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
