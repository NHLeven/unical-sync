import { DEFAULT_SETTINGS, DEFAULT_EXAM_COLOR_ID } from './presets.js';

const GCAL_API_BASE = 'https://www.googleapis.com/calendar/v3';
const GCAL_SCOPE = 'https://www.googleapis.com/auth/calendar';

/**
 * Convert an enriched schedule plan into ready-to-insert Google Calendar API v3 event payloads.
 * - Contiguous week segments use clean RRULE:FREQ=WEEKLY;COUNT=N
 * - Distinct Google Calendar colorId (1..11) per course, Tomato ("11") for exams
 * - Custom reminders for classes and exams
 * - Tagged via extendedProperties.private so re-syncing can cleanly replace without duplicates
 */
export function buildGoogleCalendarEvents(plan, settings = DEFAULT_SETTINGS) {
  const tz = settings.timezone || 'Asia/Ho_Chi_Minh';
  const classReminders = (settings.classReminders || [30, 10])
    .map((m) => parseInt(m, 10))
    .filter((m) => Number.isFinite(m) && m >= 0 && m <= 40320);
  const examReminders = (settings.examReminders || [1440, 120, 30])
    .map((m) => parseInt(m, 10))
    .filter((m) => Number.isFinite(m) && m >= 0 && m <= 40320);

  const events = [];

  for (const course of plan.courses || []) {
    if (course.enabled === false) continue;
    const prefix = settings.includeCourseCodeInTitle && course.code ? `[${course.code}] ` : '';
    const thTag =
      course.courseType === 'TH' && !/\(th\)|thực hành/i.test(course.name) ? ' (TH)' : '';
    const summary = `${prefix}${course.name}${thTag}`.trim();

    const campusLabel =
      course.campus === 'cs2'
        ? 'ĐH KHTN CS2 (Linh Trung)'
        : course.campus === 'cs1'
        ? 'ĐH KHTN CS1 (227 Nguyễn Văn Cừ)'
        : '';

    const cleanRoomCode = course.rawRoomCode || String(course.room || '').replace(/\s*\(CS[12]\)\s*/i, '').trim();
    const formattedLocation = cleanRoomCode
      ? campusLabel
        ? `Phòng ${cleanRoomCode.replace(/^phòng\s+/i, '')} — ${campusLabel}`
        : `Phòng ${course.room.replace(/^phòng\s+/i, '')}`
      : campusLabel;

    const descLines = [
      `Môn học: ${course.name}`,
      course.code ? `Mã học phần: ${course.code}${course.group ? ` • Nhóm: ${course.group}` : ''}` : null,
      `Số tín chỉ: ${course.credits} TC (${course.courseType === 'TH' ? 'Thực hành' : 'Lý thuyết'} • ${course.creditCalc.periodsPerCredit} tiết/TC)`,
      `Khung tiết: ${course.timeRange.periodLabel} (${course.numPeriods} tiết) • ${course.timeRange.startTime} – ${course.timeRange.endTime}`,
      `Lịch tuần: ${course.weeksLabel} (${course.totalSessions} buổi${course.firstDate ? ` • ${course.firstDate} → ${course.lastDate}` : ''})`,
      course.weeksSource === 'credits' ? `Tính tuần tự động: ${course.creditCalc.explanation}` : null,
      campusLabel ? `Cơ sở: ${campusLabel}` : null,
      course.room ? `Phòng học: ${course.room}` : null,
      course.lecturer ? `Giảng viên: ${course.lecturer}` : null,
      course.notes ? `Ghi chú: ${course.notes}` : null,
      '',
      '— Đồng bộ tự động bởi UniCal Sync',
    ].filter((line) => line !== null);

    (course.segments || []).forEach((seg, segIdx) => {
      if (!seg.startDate) return;
      const eventBody = {
        summary,
        location: formattedLocation,
        description: descLines.join('\n'),
        start: {
          dateTime: `${seg.startDate}T${course.timeRange.startTime}:00`,
          timeZone: tz,
        },
        end: {
          dateTime: `${seg.startDate}T${course.timeRange.endTime}:00`,
          timeZone: tz,
        },
        colorId: String(course.colorId || '7'),
        reminders:
          classReminders.length > 0
            ? {
                useDefault: false,
                overrides: classReminders.map((minutes) => ({ method: 'popup', minutes })),
              }
            : { useDefault: true },
        extendedProperties: {
          private: {
            unicalApp: 'unical-sync',
            unicalSemester: settings.semesterName || 'default',
            unicalItemType: 'class',
            unicalSyncKey: `${course.id}_seg${segIdx}`,
          },
        },
      };

      if (seg.count > 1) {
        eventBody.recurrence = [`RRULE:FREQ=WEEKLY;COUNT=${seg.count}`];
      }

      events.push({
        kind: 'class',
        sourceId: course.id,
        label: `${summary} (${seg.count > 1 ? `T${seg.startWeek}–${seg.endWeek}` : `T${seg.startWeek}`})`,
        body: eventBody,
      });
    });
  }

  for (const exam of plan.exams || []) {
    if (exam.enabled === false || !exam.date) continue;
    const examLabel = (exam.examType || 'Cuối kỳ').toUpperCase();
    const codePart = settings.includeCourseCodeInTitle && exam.code ? `[${exam.code}] ` : '';
    const summary = `📝 THI ${examLabel}: ${codePart}${exam.name}`.trim();
    const location = [
      exam.room ? `Phòng ${exam.room.replace(/^phòng\s+/i, '')}` : '',
      exam.seatNumber ? exam.seatNumber : '',
    ]
      .filter(Boolean)
      .join(' • ');

    const descLines = [
      `Kỳ thi: ${exam.examType || 'Cuối kỳ'} — ${exam.name}`,
      exam.code ? `Mã học phần: ${exam.code}` : null,
      `Số tín chỉ: ${exam.credits} TC`,
      `Thời gian thi: ${exam.timeRange.startTime} – ${exam.timeRange.endTime} (${exam.timeRange.durationMinutes} phút${exam.timeRange.inferredDuration ? ' — ước tính theo TC' : ''})`,
      exam.examSlot ? `Ca thi: ${exam.examSlot}` : null,
      exam.room ? `Phòng thi: ${exam.room}` : null,
      exam.seatNumber ? `Số báo danh / Vị trí: ${exam.seatNumber}` : null,
      exam.format ? `Hình thức thi: ${exam.format}` : null,
      exam.notes ? `Ghi chú: ${exam.notes}` : null,
      '',
      '— Đồng bộ tự động bởi UniCal Sync',
    ].filter((line) => line !== null);

    events.push({
      kind: 'exam',
      sourceId: exam.id,
      label: `${summary} (${exam.date})`,
      body: {
        summary,
        location,
        description: descLines.join('\n'),
        start: {
          dateTime: `${exam.date}T${exam.timeRange.startTime}:00`,
          timeZone: tz,
        },
        end: {
          dateTime: `${exam.date}T${exam.timeRange.endTime}:00`,
          timeZone: tz,
        },
        colorId: String(exam.colorId || DEFAULT_EXAM_COLOR_ID),
        reminders:
          examReminders.length > 0
            ? {
                useDefault: false,
                overrides: examReminders.map((minutes) => ({ method: 'popup', minutes })),
              }
            : { useDefault: true },
        extendedProperties: {
          private: {
            unicalApp: 'unical-sync',
            unicalSemester: settings.semesterName || 'default',
            unicalItemType: 'exam',
            unicalSyncKey: `${exam.id}`,
          },
        },
      },
    });
  }

  return events;
}

/**
 * Load Google Identity Services (GIS) OAuth script dynamically in browser.
 */
let gisPromise = null;
export function loadGisScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google OAuth chỉ khả dụng trên trình duyệt.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google.accounts.oauth2);
  }
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(window.google?.accounts?.oauth2));
        existing.addEventListener('error', () => reject(new Error('Không thể tải Google Identity Services.')));
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.google?.accounts?.oauth2) resolve(window.google.accounts.oauth2);
        else reject(new Error('Google Identity Services đã tải nhưng thiếu oauth2 client.'));
      };
      script.onerror = () => {
        gisPromise = null;
        reject(new Error('Không thể kết nối tới accounts.google.com để đăng nhập Google.'));
      };
      document.head.appendChild(script);
    });
  }
  return gisPromise;
}

/**
 * Request an OAuth 2.0 access token from the student's Google account using their Client ID.
 */
export async function requestGoogleAccessToken(clientId) {
  const trimmed = String(clientId || '').trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập Google OAuth Client ID trước khi đăng nhập.');
  }
  const oauth2 = await loadGisScript();
  return new Promise((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: trimmed,
      scope: GCAL_SCOPE,
      callback: (response) => {
        if (response.error) {
          reject(new Error(`Google OAuth lỗi: ${response.error_description || response.error}`));
          return;
        }
        resolve({
          accessToken: response.access_token,
          expiresIn: Number(response.expires_in) || 3600,
          obtainedAt: Date.now(),
        });
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Cửa sổ đăng nhập Google đã bị đóng hoặc bị trình duyệt chặn popup.'));
      },
    });
    tokenClient.requestAccessToken({ prompt: 'consent' });
  });
}

async function gcalFetch(path, accessToken, options = {}) {
  const res = await fetch(`${GCAL_API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function listUserCalendars(accessToken) {
  const data = await gcalFetch('/users/me/calendarList?minAccessRole=writer', accessToken);
  return (data.items || []).map((cal) => ({
    id: cal.id,
    summary: cal.summary,
    primary: Boolean(cal.primary),
    backgroundColor: cal.backgroundColor || '#039BE5',
  }));
}

export async function findOrCreateSemesterCalendar(accessToken, calendarName, timezone = 'Asia/Ho_Chi_Minh') {
  const calendars = await listUserCalendars(accessToken);
  const normalizedTarget = calendarName.trim().toLowerCase();
  const existing = calendars.find((c) => c.summary.trim().toLowerCase() === normalizedTarget);
  if (existing) {
    return { calendar: existing, created: false };
  }
  const created = await gcalFetch('/calendars', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      summary: calendarName.trim(),
      description: 'Lịch học và lịch thi đại học được đồng bộ tự động từ portal bởi UniCal Sync.',
      timeZone: timezone,
    }),
  });
  return {
    calendar: { id: created.id, summary: created.summary, primary: false },
    created: true,
  };
}

export async function clearPreviouslySyncedEvents(
  accessToken,
  calendarId,
  semesterName,
  onProgress = () => {}
) {
  const query = new URLSearchParams({
    maxResults: '250',
    privateExtendedProperty: `unicalApp=unical-sync`,
  });
  const data = await gcalFetch(
    `/calendars/${encodeURIComponent(calendarId)}/events?${query.toString()}`,
    accessToken
  );

  const items = (data.items || []).filter(
    (ev) => !semesterName || ev.extendedProperties?.private?.unicalSemester === semesterName
  );

  let deleted = 0;
  for (let i = 0; i < items.length; i += 1) {
    const ev = items[i];
    onProgress({
      phase: 'cleaning',
      current: i + 1,
      total: items.length,
      message: `Đang dọn sự kiện cũ (${i + 1}/${items.length}): ${ev.summary || ''}`,
    });
    await gcalFetch(
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(ev.id)}`,
      accessToken,
      { method: 'DELETE' }
    );
    deleted += 1;
    await sleep(90);
  }
  return deleted;
}

/**
 * Push all planned classes & exams directly to Google Calendar with colorId, reminders, and progress updates.
 */
export async function syncPlanToGoogleCalendar({
  accessToken,
  plan,
  settings,
  targetCalendarId = '',
  replaceExisting = true,
  onProgress = () => {},
}) {
  const events = buildGoogleCalendarEvents(plan, settings);
  if (events.length === 0) {
    throw new Error('Không có buổi học hoặc lịch thi nào đang được bật để đồng bộ.');
  }

  let calendarId = targetCalendarId;
  let calendarSummary = settings.calendarName || 'Lịch học đại học';

  if (settings.syncTarget === 'primary' && !calendarId) {
    calendarId = 'primary';
    calendarSummary = 'Lịch chính (Primary)';
  } else if (!calendarId) {
    onProgress({
      phase: 'calendar',
      current: 0,
      total: events.length,
      message: `Đang chuẩn bị lịch "${calendarSummary}"…`,
    });
    const res = await findOrCreateSemesterCalendar(accessToken, calendarSummary, settings.timezone);
    calendarId = res.calendar.id;
    calendarSummary = res.calendar.summary;
  }

  let deletedCount = 0;
  if (replaceExisting) {
    deletedCount = await clearPreviouslySyncedEvents(
      accessToken,
      calendarId,
      settings.semesterName,
      onProgress
    );
  }

  let createdCount = 0;
  const failedItems = [];

  for (let i = 0; i < events.length; i += 1) {
    const item = events[i];
    onProgress({
      phase: 'uploading',
      current: i + 1,
      total: events.length,
      message: `Đang tạo (${i + 1}/${events.length}): ${item.label}`,
    });

    try {
      await insertEventWithRetry(accessToken, calendarId, item.body);
      createdCount += 1;
    } catch (err) {
      failedItems.push({ label: item.label, error: err.message });
    }
    await sleep(110);
  }

  return {
    calendarId,
    calendarSummary,
    deletedCount,
    createdCount,
    totalAttempted: events.length,
    failedItems,
    calendarUrl: 'https://calendar.google.com/calendar/r',
  };
}

async function insertEventWithRetry(accessToken, calendarId, body, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await gcalFetch(`/calendars/${encodeURIComponent(calendarId)}/events`, accessToken, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    } catch (err) {
      if ((err.status === 429 || err.status === 503) && attempt < retries) {
        await sleep(500 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
  return null;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Escape text fields for RFC 5545 iCalendar (.ics).
 */
function icsEscape(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toIcsLocalStamp(isoDateTime) {
  // "2027-01-11T07:00:00" -> "20270111T070000"
  return isoDateTime.replace(/[-:]/g, '');
}

/**
 * Generate RFC 5545 .ics calendar file as an instant backup export (zero OAuth required).
 */
export function generateICS(plan, settings = DEFAULT_SETTINGS) {
  const tz = settings.timezone || 'Asia/Ho_Chi_Minh';
  const events = buildGoogleCalendarEvents(plan, settings);
  const nowUtc = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniCal Sync//Vietnamese University Schedule//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(settings.calendarName || 'Lịch học & Lịch thi')}`,
    `X-WR-TIMEZONE:${tz}`,
    'BEGIN:VTIMEZONE',
    `TZID:${tz}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0700',
    'TZOFFSETTO:+0700',
    'TZNAME:+07',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  events.forEach((ev, idx) => {
    const b = ev.body;
    const uid = `unical-${b.extendedProperties?.private?.unicalSyncKey || idx}@unical.local`;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowUtc}`);
    lines.push(`DTSTART;TZID=${tz}:${toIcsLocalStamp(b.start.dateTime)}`);
    lines.push(`DTEND;TZID=${tz}:${toIcsLocalStamp(b.end.dateTime)}`);
    if (b.recurrence?.[0]) {
      lines.push(b.recurrence[0]);
    }
    lines.push(`SUMMARY:${icsEscape(b.summary)}`);
    if (b.location) lines.push(`LOCATION:${icsEscape(b.location)}`);
    if (b.description) lines.push(`DESCRIPTION:${icsEscape(b.description)}`);

    const overrides = b.reminders?.overrides || [];
    overrides.forEach((rem) => {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`TRIGGER:-PT${rem.minutes}M`);
      lines.push(`DESCRIPTION:${icsEscape(b.summary)}`);
      lines.push('END:VALARM');
    });
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
