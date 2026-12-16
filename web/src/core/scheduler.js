import {
  DEFAULT_SETTINGS,
  TIMETABLE_PRESETS,
  getDayInfo,
  minutesToTime,
  timeToMinutes,
  formatDateYMD,
} from './presets.js';

/**
 * Parse YYYY-MM-DD safely in local calendar space (no UTC midnight shift).
 */
export function parseYMD(ymd) {
  if (!ymd || typeof ymd !== 'string') return null;
  const m = ymd.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/**
 * Return the Monday of the week containing `dateYmd`.
 */
export function getMondayOfWeek(dateYmd) {
  const d = parseYMD(dateYmd);
  if (!d) return null;
  const jsDay = d.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + offsetToMonday);
  return d;
}

/**
 * Given semester week-1 Monday and (weekNumber >= 1, dayOfWeek 2..8),
 * returns exact YYYY-MM-DD date string.
 */
export function getDateForWeekAndDay(semesterStartDate, weekNumber, dayOfWeek) {
  const monday = getMondayOfWeek(semesterStartDate);
  if (!monday) return null;
  const dayOffset = Math.max(0, Math.min(6, Number(dayOfWeek) - 2));
  const target = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate());
  target.setDate(target.getDate() + (Number(weekNumber) - 1) * 7 + dayOffset);
  return formatDateYMD(target);
}

function roundHalf(val, fallback = 1) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.round(num * 2) / 2;
}

function formatPeriodNum(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

/**
 * Convert Vietnamese day-of-week & period range (startPeriod + numPeriods, including
 * fractional half-periods like HCMUS 1–2.5, 3.5–5, 6–7.5, 8.5–10) into real clock
 * startTime & endTime using the configured period table (or campus-specific HCMUS preset).
 */
export function resolvePeriodTimeRange(
  startPeriod,
  numPeriods,
  periodTable = DEFAULT_SETTINGS.periods,
  options = {}
) {
  const safeStart = Math.max(1, roundHalf(startPeriod, 1));
  const safeCount = Math.max(0.5, roundHalf(numPeriods, 1));
  const endPeriod = Math.round((safeStart + safeCount - 1) * 2) / 2;

  // Auto-select HCMUS CS1 vs CS2 period table when a course explicitly carries campus ('cs1' | 'cs2')
  // unless the user manually customized individual period rows (presetId === 'custom').
  let activeTable = periodTable;
  let activePreset = options.presetId ? TIMETABLE_PRESETS[options.presetId] : null;
  if (options.presetId !== 'custom' && (options.campus === 'cs1' || options.campus === 'cs2')) {
    const campusPreset = options.campus === 'cs1' ? TIMETABLE_PRESETS.hcmus_cs1 : TIMETABLE_PRESETS.hcmus_cs2;
    if (campusPreset) {
      activePreset = campusPreset;
      activeTable = campusPreset.periods;
    }
  }

  const slotKey = `${formatPeriodNum(safeStart)}-${formatPeriodNum(endPeriod)}`;
  const explicitHalfSlot = activePreset?.halfPeriodSlots?.[slotKey];
  if (explicitHalfSlot) {
    const sMin = timeToMinutes(explicitHalfSlot.start);
    const eMin = timeToMinutes(explicitHalfSlot.end);
    return {
      startPeriod: safeStart,
      endPeriod,
      numPeriods: safeCount,
      startTime: explicitHalfSlot.start,
      endTime: explicitHalfSlot.end,
      durationMinutes: Math.max(15, eMin - sMin),
      periodLabel: `Tiết ${formatPeriodNum(safeStart)}–${formatPeriodNum(endPeriod)}`,
      campusApplied: activePreset?.campus || '',
    };
  }

  const sorted = [...activeTable].sort((a, b) => a.period - b.period);
  const byNum = new Map(sorted.map((p) => [Number(p.period), p]));

  const fallbackDuration =
    sorted.length > 0
      ? Math.max(30, timeToMinutes(sorted[0].end) - timeToMinutes(sorted[0].start))
      : 45;

  let startMinutes;
  let endMinutes;

  const startIsInt = Number.isInteger(safeStart);
  const endIsInt = Number.isInteger(endPeriod);

  if (startIsInt && endIsInt) {
    const startEntry = byNum.get(safeStart);
    const endEntry = byNum.get(endPeriod);

    if (startEntry) {
      startMinutes = timeToMinutes(startEntry.start);
    } else if (sorted.length > 0) {
      const last = sorted[sorted.length - 1];
      startMinutes = timeToMinutes(last.end) + (safeStart - last.period - 1) * (fallbackDuration + 5) + 5;
    } else {
      startMinutes = 7 * 60 + (safeStart - 1) * (fallbackDuration + 5);
    }

    if (endEntry) {
      endMinutes = timeToMinutes(endEntry.end);
    } else if (startEntry) {
      const knownLast = sorted[sorted.length - 1];
      if (knownLast && endPeriod > knownLast.period) {
        const extraPeriods = endPeriod - knownLast.period;
        endMinutes = timeToMinutes(knownLast.end) + extraPeriods * (fallbackDuration + 5);
      } else {
        endMinutes = startMinutes + safeCount * fallbackDuration + Math.max(0, Math.ceil(safeCount) - 1) * 5;
      }
    } else {
      endMinutes = startMinutes + safeCount * fallbackDuration + Math.max(0, Math.ceil(safeCount) - 1) * 5;
    }
  } else if (startIsInt && !endIsInt) {
    // E.g. Tiết 1 -> 2.5 (2.5 periods starting right at start of Tiết 1)
    const startEntry = byNum.get(safeStart);
    startMinutes = startEntry
      ? timeToMinutes(startEntry.start)
      : 7 * 60 + (safeStart - 1) * (fallbackDuration + 5);
    endMinutes = Math.round(startMinutes + safeCount * fallbackDuration);
  } else if (!startIsInt && endIsInt) {
    // E.g. Tiết 3.5 -> 5 or 8.5 -> 10 (2.5 periods ending right at end of Tiết 5 / Tiết 10)
    const endEntry = byNum.get(endPeriod);
    if (endEntry) {
      endMinutes = timeToMinutes(endEntry.end);
      startMinutes = Math.round(endMinutes - safeCount * fallbackDuration);
    } else {
      const floorEntry = byNum.get(Math.floor(safeStart));
      startMinutes = floorEntry
        ? Math.round(timeToMinutes(floorEntry.start) + 0.5 * fallbackDuration)
        : Math.round(7 * 60 + (safeStart - 1) * fallbackDuration);
      endMinutes = Math.round(startMinutes + safeCount * fallbackDuration);
    }
  } else {
    const floorEntry = byNum.get(Math.floor(safeStart));
    startMinutes = floorEntry
      ? Math.round(timeToMinutes(floorEntry.start) + (safeStart - Math.floor(safeStart)) * fallbackDuration)
      : Math.round(7 * 60 + (safeStart - 1) * fallbackDuration);
    endMinutes = Math.round(startMinutes + safeCount * fallbackDuration);
  }

  const periodLabel =
    safeCount === 1
      ? `Tiết ${formatPeriodNum(safeStart)}`
      : `Tiết ${formatPeriodNum(safeStart)}–${formatPeriodNum(endPeriod)}`;

  return {
    startPeriod: safeStart,
    endPeriod,
    numPeriods: safeCount,
    startTime: minutesToTime(startMinutes),
    endTime: minutesToTime(endMinutes),
    durationMinutes: Math.max(15, endMinutes - startMinutes),
    periodLabel,
    campusApplied: activePreset?.campus || '',
  };
}

/**
 * Calculate total required study periods and number of weeks from credits & periods/week.
 * Vietnamese higher-ed standard (TT 08/2021/TT-BGDĐT):
 * - Lý thuyết (LT): 15 tiết / tín chỉ
 * - Thực hành / Thí nghiệm (TH): 30 tiết / tín chỉ
 */
export function calculateWeeksFromCredits(course, allCourses = [], settings = DEFAULT_SETTINGS) {
  const credits = Math.max(0.5, Number(course.credits) || 3);
  const isPractice = String(course.courseType || 'LT').toUpperCase() === 'TH';
  const periodsPerCredit = isPractice
    ? Number(settings.practicePeriodsPerCredit) || 30
    : Number(settings.theoryPeriodsPerCredit) || 15;

  const totalPeriods = Math.round(credits * periodsPerCredit);

  // Sum periods per week across sessions sharing the same course code + type (if code exists)
  const sameCourseSessions =
    course.code && allCourses.length > 0
      ? allCourses.filter(
          (c) =>
            c.enabled !== false &&
            c.code &&
            c.code.trim().toLowerCase() === course.code.trim().toLowerCase() &&
            String(c.courseType || 'LT').toUpperCase() === (isPractice ? 'TH' : 'LT')
        )
      : [course];

  const rawWeeklyPeriods = sameCourseSessions.reduce(
    (sum, s) => sum + (roundHalf(s.numPeriods, 1) || 1),
    0
  );
  const weeklyPeriods = Math.max(0.5, Math.round(rawWeeklyPeriods * 2) / 2);

  const calculatedWeeks = Math.max(1, Math.min(30, Math.ceil(totalPeriods / weeklyPeriods)));
  const sessionPeriods = Math.max(0.5, roundHalf(course.numPeriods, 1));

  return {
    credits,
    periodsPerCredit,
    totalPeriods,
    weeklyPeriods,
    sessionPeriods,
    sessionsPerWeek: sameCourseSessions.length,
    calculatedWeeks,
    explanation: `${credits} TC × ${periodsPerCredit} tiết = ${totalPeriods} tiết ÷ ${formatPeriodNum(weeklyPeriods)} tiết/tuần = ${calculatedWeeks} tuần`,
  };
}

/**
 * Parse Vietnamese date strings like dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd into YYYY-MM-DD.
 */
export function parseVietnameseDate(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (iso) {
    return `${iso[1]}-${String(Number(iso[2])).padStart(2, '0')}-${String(Number(iso[3])).padStart(2, '0')}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (dmy) {
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    return `${year}-${String(Number(dmy[2])).padStart(2, '0')}-${String(Number(dmy[1])).padStart(2, '0')}`;
  }
  return null;
}

/**
 * Parse Vietnamese university week notations into sorted unique 1-based week indices.
 * Supported formats:
 * 1) Edusoft / PSC mask string: "123456789012345", "--3456--9012345", "12345_____12345"
 * 2) Explicit week ranges/lists: "Tuần 1-15", "1-6, 8-15", "1,2,3,5,6"
 * 3) Date range: "07/09/2026 - 20/12/2026"
 * 4) Fallback: 1..fallbackWeeks (computed from credits & periods)
 */
export function parseWeeksSpec(weeksRaw, fallbackWeeks = 15, semesterStartDate = DEFAULT_SETTINGS.semesterStartDate) {
  const makeRange = (start, end) => {
    const out = [];
    for (let w = Math.max(1, start); w <= Math.min(52, end); w += 1) out.push(w);
    return out;
  };

  if (!weeksRaw || !String(weeksRaw).trim()) {
    return {
      weeks: makeRange(1, fallbackWeeks),
      source: 'credits',
    };
  }

  const raw = String(weeksRaw).trim();

  // Case 1: Explicit date range "dd/mm/yyyy - dd/mm/yyyy" or "dd/mm/yyyy -> dd/mm/yyyy"
  const dateRangeMatch = raw.match(
    /(\d{1,4}[-/]\d{1,2}[-/]\d{1,4})\s*(?:-|–|->|→|đến|to)\s*(\d{1,4}[-/]\d{1,2}[-/]\d{1,4})/i
  );
  if (dateRangeMatch) {
    const startYmd = parseVietnameseDate(dateRangeMatch[1]);
    const endYmd = parseVietnameseDate(dateRangeMatch[2]);
    const semMon = getMondayOfWeek(semesterStartDate);
    const startD = parseYMD(startYmd);
    const endD = parseYMD(endYmd);
    if (semMon && startD && endD && endD >= startD) {
      const startWeek = Math.max(1, Math.floor((startD - semMon) / (7 * 86400000)) + 1);
      const endWeek = Math.max(startWeek, Math.floor((endD - semMon) / (7 * 86400000)) + 1);
      return {
        weeks: makeRange(startWeek, Math.min(startWeek + 30, endWeek)),
        source: 'date_range',
        explicitDateRange: { startYmd, endYmd },
      };
    }
  }

  // Case 2: Edusoft/PSC character-position week mask (e.g. "--3456789012345", "12345--89012345", "123456789012345")
  if (/^[0-9\-_.xX]{5,40}$/.test(raw) && !/^\d{1,2}-\d{1,2}$/.test(raw)) {
    const weeks = [];
    for (let i = 0; i < raw.length; i += 1) {
      const ch = raw[i];
      if (ch !== '-' && ch !== '_' && ch !== '.') {
        weeks.push(i + 1);
      }
    }
    if (weeks.length > 0) {
      return { weeks, source: 'week_mask' };
    }
  }

  // Case 3: Ranges / comma-separated week lists ("Tuần 1-15", "1-6, 8-15", "T2-T10")
  const cleaned = raw.replace(/tuần|tuan|week|w|t(?=\d)/gi, '').trim();
  const tokens = cleaned.split(/[,;+\s]+/).filter(Boolean);
  const weekSet = new Set();
  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d{1,2})\s*(?:-|–|\.\.|→|->)\s*(\d{1,2})$/);
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      if (a >= 1 && b >= a && b <= 52) {
        for (let w = a; w <= b; w += 1) weekSet.add(w);
      }
    } else if (/^\d{1,2}$/.test(token)) {
      const n = Number(token);
      if (n >= 1 && n <= 52) weekSet.add(n);
    }
  }

  if (weekSet.size > 0) {
    return {
      weeks: Array.from(weekSet).sort((a, b) => a - b),
      source: 'week_list',
    };
  }

  return {
    weeks: makeRange(1, fallbackWeeks),
    source: 'credits',
  };
}

/**
 * Group sorted week indices into contiguous segments for clean RRULE generation.
 */
export function groupContiguousWeeks(weeks = []) {
  const sorted = Array.from(new Set(weeks.map(Number).filter((w) => w >= 1))).sort((a, b) => a - b);
  if (sorted.length === 0) return [];
  const segments = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    const cur = sorted[i];
    if (cur === prev + 1) {
      prev = cur;
    } else {
      segments.push({ startWeek: start, endWeek: prev, count: prev - start + 1 });
      start = cur;
      prev = cur;
    }
  }
  segments.push({ startWeek: start, endWeek: prev, count: prev - start + 1 });
  return segments;
}

export function formatSegmentsLabel(segments) {
  if (!segments || segments.length === 0) return 'Chưa có tuần';
  return segments
    .map((seg) => (seg.count === 1 ? `T${seg.startWeek}` : `T${seg.startWeek}–${seg.endWeek}`))
    .join(', ');
}

/**
 * Resolve exam time range (startTime, endTime, durationMinutes).
 * If durationMinutes is missing, infer Vietnamese university standard from credits.
 */
export function resolveExamTimeRange(exam, periodTable = DEFAULT_SETTINGS.periods) {
  let startTime = exam.startTime && /^\d{1,2}:\d{2}$/.test(exam.startTime.trim())
    ? exam.startTime.trim().padStart(5, '0')
    : '';

  if (!startTime && exam.startPeriod) {
    const resolved = resolvePeriodTimeRange(exam.startPeriod, 1, periodTable);
    startTime = resolved.startTime;
  }

  if (!startTime) {
    const slotText = String(exam.examSlot || '').toLowerCase();
    if (/ca\s*1|slot\s*1|sáng/.test(slotText)) startTime = '07:30';
    else if (/ca\s*2|slot\s*2/.test(slotText)) startTime = '09:30';
    else if (/ca\s*3|slot\s*3|chiều/.test(slotText)) startTime = '13:30';
    else if (/ca\s*4|slot\s*4/.test(slotText)) startTime = '15:30';
    else startTime = '07:30';
  }

  const credits = Number(exam.credits) || 3;
  const inferredDuration = credits <= 2 ? 60 : credits >= 4 ? 120 : 90;
  const durationMinutes = Math.max(30, parseInt(exam.durationMinutes, 10) || inferredDuration);
  const startMin = timeToMinutes(startTime);
  const endTime = minutesToTime(startMin + durationMinutes);

  return {
    startTime,
    endTime,
    durationMinutes,
    inferredDuration: !exam.durationMinutes,
  };
}

/**
 * Enrich all courses and exams with converted clock times, calculated week ranges,
 * concrete calendar dates (honoring per-course Tuần bắt đầu / startDateOverride),
 * conflict alerts, and workload statistics.
 */
export function computeSchedulePlan(courses = [], exams = [], settings = DEFAULT_SETTINGS) {
  const enrichedCourses = courses.map((course) => {
    const timeRange = resolvePeriodTimeRange(
      course.startPeriod,
      course.numPeriods,
      settings.periods,
      {
        presetId: settings.presetId,
        campus: course.campus || '',
      }
    );
    const creditCalc = calculateWeeksFromCredits(course, courses, settings);
    const effectiveSemStart = course.startDateOverride || settings.semesterStartDate;
    const parsedWeeks = parseWeeksSpec(
      course.weeksRaw,
      creditCalc.calculatedWeeks,
      effectiveSemStart
    );
    const segments = groupContiguousWeeks(parsedWeeks.weeks);

    const concreteSegments = segments.map((seg) => ({
      ...seg,
      startDate: getDateForWeekAndDay(effectiveSemStart, seg.startWeek, course.dayOfWeek),
      endDate: getDateForWeekAndDay(effectiveSemStart, seg.endWeek, course.dayOfWeek),
    }));

    const occurrenceDates = parsedWeeks.weeks
      .map((w) => getDateForWeekAndDay(effectiveSemStart, w, course.dayOfWeek))
      .filter(Boolean);

    const firstDate = concreteSegments[0]?.startDate || null;
    const lastDate = concreteSegments[concreteSegments.length - 1]?.endDate || null;
    const dayInfo = getDayInfo(course.dayOfWeek);

    return {
      ...course,
      dayInfo,
      timeRange,
      creditCalc,
      weeks: parsedWeeks.weeks,
      weeksSource: parsedWeeks.source,
      segments: concreteSegments,
      occurrenceDates,
      weeksLabel: formatSegmentsLabel(concreteSegments),
      firstDate,
      lastDate,
      totalSessions: parsedWeeks.weeks.length,
    };
  });

  const enrichedExams = exams.map((exam) => {
    const timeRange = resolveExamTimeRange(exam, settings.periods);
    const parsedDate = parseVietnameseDate(exam.date) || exam.date;
    return {
      ...exam,
      date: parsedDate,
      timeRange,
    };
  });

  // Detect class schedule conflicts using concrete calendar occurrence dates
  // (so staggered HCMUS courses starting 28/09 vs 07/12 don't trigger false alarms!)
  const conflicts = [];
  const activeCourses = enrichedCourses.filter((c) => c.enabled !== false);
  for (let i = 0; i < activeCourses.length; i += 1) {
    for (let j = i + 1; j < activeCourses.length; j += 1) {
      const a = activeCourses[i];
      const b = activeCourses[j];
      if (Number(a.dayOfWeek) !== Number(b.dayOfWeek)) continue;
      const aStart = timeToMinutes(a.timeRange.startTime);
      const aEnd = timeToMinutes(a.timeRange.endTime);
      const bStart = timeToMinutes(b.timeRange.startTime);
      const bEnd = timeToMinutes(b.timeRange.endTime);
      if (aStart < bEnd && bStart < aEnd) {
        const bDateSet = new Set(b.occurrenceDates);
        const overlapDates = a.occurrenceDates.filter((d) => bDateSet.has(d));
        if (overlapDates.length > 0) {
          conflicts.push({
            type: 'class',
            aId: a.id,
            bId: b.id,
            message: `Trùng lịch học ${a.dayInfo.label}: "${a.name}" (${a.timeRange.startTime}–${a.timeRange.endTime}) và "${b.name}" (${b.timeRange.startTime}–${b.timeRange.endTime}) ở ${overlapDates.length} buổi (${overlapDates[0]}…).`,
          });
        }
      }
    }
  }

  // Detect exam conflicts (same date, overlapping times)
  const activeExams = enrichedExams.filter((e) => e.enabled !== false && e.date);
  for (let i = 0; i < activeExams.length; i += 1) {
    for (let j = i + 1; j < activeExams.length; j += 1) {
      const a = activeExams[i];
      const b = activeExams[j];
      if (a.date !== b.date) continue;
      const aStart = timeToMinutes(a.timeRange.startTime);
      const aEnd = timeToMinutes(a.timeRange.endTime);
      const bStart = timeToMinutes(b.timeRange.startTime);
      const bEnd = timeToMinutes(b.timeRange.endTime);
      if (aStart < bEnd && bStart < aEnd) {
        conflicts.push({
          type: 'exam',
          aId: a.id,
          bId: b.id,
          message: `Trùng lịch thi ngày ${a.date}: "${a.name}" (${a.timeRange.startTime}–${a.timeRange.endTime}) và "${b.name}" (${b.timeRange.startTime}–${b.timeRange.endTime}).`,
        });
      }
    }
  }

  // Deduplicate credits by (course code + courseType) so split LT (3 TC) + TH (1 TC)
  // courses sum properly to 4 TC, while multi-session LT courses aren't double-counted.
  const uniqueCourseKeys = new Set();
  const uniqueTypedCredits = new Map();
  for (const c of activeCourses) {
    const baseKey = (c.code || c.name || c.id).trim().toLowerCase();
    uniqueCourseKeys.add(baseKey);
    const typedKey = `${baseKey}|${String(c.courseType || 'LT').toUpperCase()}`;
    if (!uniqueTypedCredits.has(typedKey)) {
      uniqueTypedCredits.set(typedKey, Number(c.credits) || 0);
    }
  }
  const totalCredits = Array.from(uniqueTypedCredits.values()).reduce((s, n) => s + n, 0);
  const rawWeeklySum = activeCourses.reduce((s, c) => s + (Number(c.numPeriods) || 0), 0);
  const totalWeeklyPeriods = Math.round(rawWeeklySum * 10) / 10;
  const totalClassEvents = activeCourses.reduce((s, c) => s + c.segments.length, 0);
  const totalClassOccurrences = activeCourses.reduce((s, c) => s + c.totalSessions, 0);
  const totalExamEvents = activeExams.length;

  return {
    courses: enrichedCourses,
    exams: enrichedExams,
    conflicts,
    stats: {
      uniqueCoursesCount: uniqueCourseKeys.size,
      activeSessionsCount: activeCourses.length,
      totalCredits,
      totalWeeklyPeriods,
      totalClassEvents,
      totalClassOccurrences,
      totalExamEvents,
      totalGoogleEvents: totalClassEvents + totalExamEvents,
    },
  };
}
