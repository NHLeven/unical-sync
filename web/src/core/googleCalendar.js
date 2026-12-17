import { DEFAULT_SETTINGS, DEFAULT_EXAM_COLOR_ID } from './presets.js';

/**
 * Compute RFC 3339 UTC offset suffix (e.g. "+07:00") for an IANA timezone.
 */
export function getTimezoneOffsetSuffix(timeZone = 'Asia/Ho_Chi_Minh') {
  if (/^Asia\/(Ho_Chi_Minh|Saigon|Bangkok|Phnom_Penh|Vientiane|Jakarta)$/i.test(timeZone)) {
    return '+07:00';
  }
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    }).formatToParts(new Date());
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    const m = tzPart.match(/GMT([+-]\d{2}:\d{2})/);
    if (m) return m[1];
  } catch {
    // Fallback to Vietnam GMT+7
  }
  return '+07:00';
}

/**
 * Extract local "YYYYMMDDTHHMMSS" stamp from an ISO/RFC3339 dateTime string
 * (safely stripping any trailing "+07:00" or "Z" offset first!).
 */
export function toIcsLocalStamp(isoDateTime) {
  const localPart = String(isoDateTime || '')
    .trim()
    .replace(/([+-]\d{2}:\d{2}|Z)$/i, '')
    .replace(/\.\d+$/, '');
  return localPart.replace(/[-:]/g, '');
}

/**
 * Build a 1-click Google Calendar TEMPLATE URL for adding a single course series or exam
 * straight in the browser with zero setup.
 */
export function buildGoogleCalendarTemplateUrl({
  summary,
  startDateTime,
  endDateTime,
  timeZone = 'Asia/Ho_Chi_Minh',
  location = '',
  description = '',
  recurrenceRule = '',
}) {
  const startStamp = toIcsLocalStamp(startDateTime);
  const endStamp = toIcsLocalStamp(endDateTime);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: summary || 'Lịch học',
    dates: `${startStamp}/${endStamp}`,
    ctz: timeZone,
  });
  if (location) params.set('location', location);
  if (description) params.set('details', description);
  if (recurrenceRule) params.set('recur', recurrenceRule);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Normalize reminder minutes to Google Calendar & Apps Script rules:
 * - 5 <= minutes <= 40320 (4 weeks) for Apps Script compatibility
 * - At most 5 reminders per event, deduplicated and sorted ascending
 */
function normalizeReminders(list, fallback) {
  const raw = Array.isArray(list) ? list : fallback;
  const unique = Array.from(
    new Set(
      raw
        .map((m) => parseInt(m, 10))
        .filter((m) => Number.isFinite(m) && m >= 5 && m <= 40320)
    )
  ).sort((a, b) => a - b);
  return unique.slice(0, 5);
}

/**
 * Convert an enriched schedule plan into canonical Google Calendar event descriptors.
 * - Valid RFC 3339 dateTime with explicit timezone offset (e.g. "2026-09-28T07:30:00+07:00")
 * - Contiguous week segments use clean RRULE:FREQ=WEEKLY;COUNT=N
 * - Distinct Google Calendar colorId (1..11) per course, Tomato ("11") for exams
 * - Direct 1-click Google Calendar TEMPLATE link on every item
 */
export function buildGoogleCalendarEvents(plan, settings = DEFAULT_SETTINGS) {
  const tz = settings.timezone || 'Asia/Ho_Chi_Minh';
  const tzOffset = getTimezoneOffsetSuffix(tz);
  const classReminders = normalizeReminders(settings.classReminders, [30, 10]);
  const examReminders = normalizeReminders(settings.examReminders, [1440, 120, 30]);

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

    const cleanRoomCode =
      course.rawRoomCode ||
      String(course.room || '')
        .replace(/\s*\(CS[12]\)\s*/i, '')
        .trim();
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

    const description = descLines.join('\n');

    (course.segments || []).forEach((seg, segIdx) => {
      if (!seg.startDate) return;
      const startDateTime = `${seg.startDate}T${course.timeRange.startTime}:00${tzOffset}`;
      const endDateTime = `${seg.startDate}T${course.timeRange.endTime}:00${tzOffset}`;
      const rrule = seg.count > 1 ? `RRULE:FREQ=WEEKLY;COUNT=${seg.count}` : '';
      const syncKey = `${course.id}_seg${segIdx}`;

      const eventBody = {
        summary,
        location: formattedLocation,
        description,
        start: {
          dateTime: startDateTime,
          timeZone: tz,
        },
        end: {
          dateTime: endDateTime,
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
            unicalSyncKey: syncKey,
          },
        },
      };

      if (rrule) {
        eventBody.recurrence = [rrule];
      }

      events.push({
        kind: 'class',
        sourceId: course.id,
        repeatCount: seg.count,
        remindersMinutes: classReminders,
        label: `${summary} (${seg.count > 1 ? `T${seg.startWeek}–${seg.endWeek}` : `T${seg.startWeek}`})`,
        templateUrl: buildGoogleCalendarTemplateUrl({
          summary,
          startDateTime,
          endDateTime,
          timeZone: tz,
          location: formattedLocation,
          description,
          recurrenceRule: rrule,
        }),
        body: eventBody,
      });
    });
  }

  for (const exam of plan.exams || []) {
    if (exam.enabled === false || !exam.date) continue;
    const examLabel = (exam.examType || 'Cuối kỳ').toUpperCase();
    const codePart = settings.includeCourseCodeInTitle && exam.code ? `[${exam.code}] ` : '';
    const summary = `THI ${examLabel}: ${codePart}${exam.name}`.trim();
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

    const description = descLines.join('\n');
    const startDateTime = `${exam.date}T${exam.timeRange.startTime}:00${tzOffset}`;
    const endDateTime = `${exam.date}T${exam.timeRange.endTime}:00${tzOffset}`;

    events.push({
      kind: 'exam',
      sourceId: exam.id,
      repeatCount: 1,
      remindersMinutes: examReminders,
      label: `${summary} (${exam.date})`,
      templateUrl: buildGoogleCalendarTemplateUrl({
        summary,
        startDateTime,
        endDateTime,
        timeZone: tz,
        location,
        description,
      }),
      body: {
        summary,
        location,
        description,
        start: {
          dateTime: startDateTime,
          timeZone: tz,
        },
        end: {
          dateTime: endDateTime,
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
 * Build compact JSON payload used by Google Apps Script (both direct paste-and-run & 1-click Web App webhook).
 */
export function buildAppsScriptPayload(
  plan,
  settings = DEFAULT_SETTINGS,
  { replaceExisting = true, webhookSecret = '' } = {}
) {
  const tz = settings.timezone || 'Asia/Ho_Chi_Minh';
  const events = buildGoogleCalendarEvents(plan, settings);

  return {
    app: 'unical-sync',
    version: 2,
    secret: webhookSecret || '',
    semesterName: settings.semesterName || 'Học kỳ',
    calendarName: settings.calendarName || 'Lịch học & Lịch thi',
    syncTarget: settings.syncTarget === 'primary' ? 'primary' : 'dedicated',
    timeZone: tz,
    replaceExisting: Boolean(replaceExisting),
    events: events.map((ev) => ({
      syncKey: ev.body.extendedProperties?.private?.unicalSyncKey || ev.sourceId,
      itemType: ev.kind,
      summary: ev.body.summary,
      location: ev.body.location || '',
      description: ev.body.description || '',
      startIso: ev.body.start.dateTime,
      endIso: ev.body.end.dateTime,
      repeatCount: ev.repeatCount || 1,
      colorId: String(ev.body.colorId || '7'),
      reminders: ev.remindersMinutes || [],
    })),
  };
}

/**
 * Generate a 100% self-contained Google Apps Script (Code.gs) that requires ZERO Google Cloud Project
 * and ZERO OAuth Client ID:
 * - Mode A (30s Instant Run): Paste into https://script.google.com and click ▶ Run (syncUniCalSchedule is first!)
 * - Mode B (1-Click Webhook): Deploy as Web App ("Anyone") and paste the /exec URL into UniCal Sync for 1-click pushes forever.
 */
export function generateGoogleAppsScript(
  plan,
  settings = DEFAULT_SETTINGS,
  { replaceExisting = true, webhookSecret = '' } = {}
) {
  const payload = buildAppsScriptPayload(plan, settings, { replaceExisting, webhookSecret });
  const payloadJson = JSON.stringify(payload, null, 2);

  return `/**
 * ============================================================================
 * UNICAL SYNC — ĐỒNG BỘ LỊCH HỌC & LỊCH THI LÊN GOOGLE CALENDAR
 * Không cần Google Cloud Console • Không cần OAuth Client ID • Đủ 11 màu & Nhắc nhở
 *
 * CÁCH CHẠY NGAY (30 GIÂY):
 *   1. Nhấn Ctrl+S để lưu dự án.
 *   2. Đảm bảo ô chọn hàm phía trên đang là "syncUniCalSchedule" rồi bấm nút ▶ Chạy (Run).
 *   3. Lần đầu chạy: Bấm "Xem lại quyền" -> Chọn tài khoản Google của bạn ->
 *      (Nếu hiện cảnh báo ứng dụng cá nhân: bấm "Nâng cao / Advanced" -> "Đi tới ... (không an toàn)")
 *      -> Bấm "Cho phép / Allow".
 *
 * TÙY CHỌN ĐỒNG BỘ 1 CHẠM TỪ WEB CHO CÁC KỲ SAU:
 *   Bấm "Triển khai (Deploy)" -> "Tùy chọn triển khai mới (New deployment)" ->
 *   Chọn loại "Ứng dụng web (Web app)" -> Thực thi dưới dạng: "Tôi (Me)" ->
 *   Ai có quyền truy cập: "Bất kỳ ai (Anyone)" -> Copy URL (.../exec) dán vào UniCal Sync.
 * ============================================================================
 */

var WEBHOOK_SECRET = ${JSON.stringify(webhookSecret || '')};

/**
 * Bấm nút ▶ Chạy (Run) hàm này để đẩy ngay lịch học & lịch thi hiện tại vào Google Calendar!
 */
function syncUniCalSchedule() {
  var result = runUniCalSync_(EMBEDDED_PAYLOAD_);
  Logger.log('✅ ĐỒNG BỘ THÀNH CÔNG!');
  Logger.log('• Lịch đích: ' + result.calendarName);
  Logger.log('• Đã dọn sự kiện cũ của kỳ này: ' + result.deletedCount);
  Logger.log('• Đã tạo mới: ' + result.createdCount + ' chuỗi lịch học / lịch thi');
  return result;
}

/**
 * Webhook nhận lệnh đẩy 1 chạm trực tiếp từ giao diện UniCal Sync Web App.
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '';
    if (!raw) throw new Error('Không nhận được dữ liệu lịch từ Web App.');
    var incoming = JSON.parse(raw);
    if (WEBHOOK_SECRET && incoming.secret !== WEBHOOK_SECRET) {
      throw new Error('Mã bảo mật Webhook không khớp. Hãy copy lại mã Apps Script mới nhất hoặc kiểm tra mã bảo mật.');
    }
    var res = runUniCalSync_(incoming);
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, result: res }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, app: 'UniCal Sync Webhook Ready' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function runUniCalSync_(payload) {
  var tz = payload.timeZone || 'Asia/Ho_Chi_Minh';
  var cal;

  if (payload.syncTarget === 'primary') {
    cal = CalendarApp.getDefaultCalendar();
  } else {
    var targetName = (payload.calendarName || 'Lịch học & Lịch thi').trim();
    var found = CalendarApp.getCalendarsByName(targetName);
    if (found && found.length > 0) {
      cal = found[0];
      cal.setTimeZone(tz);
    } else {
      cal = CalendarApp.createCalendar(targetName, {
        timeZone: tz,
        summary: 'Lịch học và lịch thi đại học được đồng bộ tự động bởi UniCal Sync.'
      });
    }
    try { cal.setSelected(true); } catch (_) {}
  }

  var COLOR_MAP = {
    '1': CalendarApp.EventColor.PALE_BLUE,
    '2': CalendarApp.EventColor.PALE_GREEN,
    '3': CalendarApp.EventColor.MAUVE,
    '4': CalendarApp.EventColor.PALE_RED,
    '5': CalendarApp.EventColor.YELLOW,
    '6': CalendarApp.EventColor.ORANGE,
    '7': CalendarApp.EventColor.CYAN,
    '8': CalendarApp.EventColor.GRAY,
    '9': CalendarApp.EventColor.BLUE,
    '10': CalendarApp.EventColor.GREEN,
    '11': CalendarApp.EventColor.RED
  };

  var deletedCount = 0;
  if (payload.replaceExisting !== false) {
    var cleanStart = new Date(Date.now() - 365 * 86400000);
    var cleanEnd = new Date(Date.now() + 730 * 86400000);
    var items = payload.events || [];
    for (var k = 0; k < items.length; k++) {
      var st = new Date(items[k].startIso);
      if (!isNaN(st.getTime())) {
        if (st.getTime() - 30 * 86400000 < cleanStart.getTime()) {
          cleanStart = new Date(st.getTime() - 30 * 86400000);
        }
        if (st.getTime() + 300 * 86400000 > cleanEnd.getTime()) {
          cleanEnd = new Date(st.getTime() + 300 * 86400000);
        }
      }
    }

    var existing = cal.getEvents(cleanStart, cleanEnd);
    var deletedSeries = {};
    for (var i = 0; i < existing.length; i++) {
      var ev = existing[i];
      if (ev.getTag('unicalApp') !== 'unical-sync') continue;
      if (payload.semesterName && ev.getTag('unicalSemester') !== payload.semesterName) continue;
      if (ev.isRecurringEvent()) {
        var series = ev.getEventSeries();
        var sid = series.getId();
        if (!deletedSeries[sid]) {
          deletedSeries[sid] = true;
          series.deleteEventSeries();
          deletedCount++;
        }
      } else {
        ev.deleteEvent();
        deletedCount++;
      }
    }
  }

  // Kiểm tra múi giờ của Script để tránh lệch 1 giờ DST nếu tài khoản Google đặt múi giờ Mỹ/Châu Âu
  var scriptTz = Session.getScriptTimeZone() || '';
  var canUseNativeSeries =
    scriptTz === tz ||
    /^(Asia\\/(Ho_Chi_Minh|Saigon|Bangkok|Phnom_Penh|Vientiane|Jakarta)|Etc\\/GMT-7)$/i.test(scriptTz);

  var createdCount = 0;
  var list = payload.events || [];

  for (var j = 0; j < list.length; j++) {
    var item = list[j];
    var startDt = new Date(item.startIso);
    var endDt = new Date(item.endIso);
    var count = Math.max(1, Number(item.repeatCount) || 1);
    var opts = {
      location: item.location || '',
      description: item.description || ''
    };
    var colorEnum = COLOR_MAP[String(item.colorId)] || CalendarApp.EventColor.CYAN;

    if (count > 1 && canUseNativeSeries) {
      var rec = CalendarApp.newRecurrence().addWeeklyRule().times(count);
      var ser = cal.createEventSeries(item.summary, startDt, endDt, rec, opts);
      applyMetaAndReminders_(ser, colorEnum, item.reminders, payload.semesterName);
      createdCount++;
    } else if (count > 1) {
      for (var w = 0; w < count; w++) {
        var occStart = new Date(startDt.getTime() + w * 7 * 86400000);
        var occEnd = new Date(endDt.getTime() + w * 7 * 86400000);
        var occEv = cal.createEvent(item.summary, occStart, occEnd, opts);
        applyMetaAndReminders_(occEv, colorEnum, item.reminders, payload.semesterName);
      }
      createdCount++;
    } else {
      var single = cal.createEvent(item.summary, startDt, endDt, opts);
      applyMetaAndReminders_(single, colorEnum, item.reminders, payload.semesterName);
      createdCount++;
    }
  }

  return {
    calendarName: cal.getName(),
    calendarId: cal.getId(),
    deletedCount: deletedCount,
    createdCount: createdCount
  };
}

function applyMetaAndReminders_(target, colorEnum, reminders, semesterName) {
  try { target.setColor(colorEnum); } catch (_) {}
  target.setTag('unicalApp', 'unical-sync');
  target.setTag('unicalSemester', semesterName || 'default');
  if (reminders && reminders.length > 0) {
    target.removeAllReminders();
    for (var r = 0; r < Math.min(5, reminders.length); r++) {
      var mins = Math.max(5, Math.min(40320, Math.round(Number(reminders[r]) || 10)));
      target.addPopupReminder(mins);
    }
  }
}

var EMBEDDED_PAYLOAD_ = ${payloadJson};
`;
}

/**
 * Push schedule directly from the browser to the user's deployed Google Apps Script Web App (/exec).
 * Uses `text/plain;charset=utf-8` so the browser performs a simple CORS POST (no OPTIONS preflight block!).
 */
export async function pushViaAppsScriptWebhook({
  webhookUrl,
  webhookSecret = '',
  plan,
  settings = DEFAULT_SETTINGS,
  replaceExisting = true,
}) {
  const url = String(webhookUrl || '').trim();
  if (!url) {
    throw new Error('Vui lòng dán URL ứng dụng web Apps Script (kết thúc bằng /exec).');
  }
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(?:\?.*)?$/i.test(url)) {
    if (/\/dev(?:\?.*)?$/i.test(url) || /script\.google\.com\/home\/projects/i.test(url)) {
      throw new Error(
        'URL bạn dán là link chỉnh sửa hoặc bản /dev. Hãy vào "Triển khai → Tùy chọn triển khai mới → Ứng dụng web (Ai có quyền truy cập: Bất kỳ ai)" và copy đúng link kết thúc bằng /exec.'
      );
    }
    throw new Error('URL Webhook không hợp lệ. Link chuẩn có dạng: https://script.google.com/macros/s/.../exec');
  }

  const payload = buildAppsScriptPayload(plan, settings, { replaceExisting, webhookSecret });
  if (payload.events.length === 0) {
    throw new Error('Không có buổi học hoặc lịch thi nào đang được bật để đồng bộ.');
  }

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Không kết nối được tới Apps Script Web App. Hãy kiểm tra khi Deploy bạn đã chọn "Ai có quyền truy cập: Bất kỳ ai (Anyone)" chưa, sau đó tạo bản triển khai mới (New deployment).'
    );
  }

  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      'Apps Script trả về trang HTML thay vì JSON — thường do quyền truy cập Web App chưa để là "Bất kỳ ai (Anyone)". Hãy kiểm tra lại mục Quản lý triển khai (Manage deployments).'
    );
  }

  if (!data?.ok) {
    throw new Error(data?.error || 'Apps Script báo lỗi khi đồng bộ lịch.');
  }

  return {
    calendarSummary: data.result?.calendarName || settings.calendarName,
    calendarId: data.result?.calendarId || '',
    deletedCount: Number(data.result?.deletedCount) || 0,
    createdCount: Number(data.result?.createdCount) || 0,
    totalAttempted: payload.events.length,
    calendarUrl: 'https://calendar.google.com/calendar/r',
  };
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

/**
 * Fold a single iCalendar content line at <= 75 UTF-8 octets per RFC 5545 Section 3.1,
 * never splitting in the middle of a multi-byte Vietnamese UTF-8 character.
 */
export function foldIcsLine(line) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) {
    return line;
  }

  const chunks = [];
  let current = '';
  let currentBytes = 0;
  let maxBytes = 75; // First line 75 octets; continuation lines have 1 leading space -> 74 payload octets

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
      maxBytes = 74;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join('\r\n ');
}

/**
 * Generate strict RFC 5545 .ics calendar file (75-octet UTF-8 line folding + collision-free UIDs)
 * for instant error-free import into Google Calendar, Apple Calendar, or Outlook.
 */
export function generateICS(plan, settings = DEFAULT_SETTINGS) {
  const tz = settings.timezone || 'Asia/Ho_Chi_Minh';
  const events = buildGoogleCalendarEvents(plan, settings);
  const now = new Date();
  const nowUtc = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const batchStamp = now.getTime().toString(36);

  const rawLines = [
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
    const syncKey = b.extendedProperties?.private?.unicalSyncKey || idx;
    const uid = `unical-${batchStamp}-${syncKey}@unical.sync`;
    rawLines.push('BEGIN:VEVENT');
    rawLines.push(`UID:${uid}`);
    rawLines.push(`DTSTAMP:${nowUtc}`);
    rawLines.push(`DTSTART;TZID=${tz}:${toIcsLocalStamp(b.start.dateTime)}`);
    rawLines.push(`DTEND;TZID=${tz}:${toIcsLocalStamp(b.end.dateTime)}`);
    if (b.recurrence?.[0]) {
      rawLines.push(b.recurrence[0]);
    }
    rawLines.push(`SUMMARY:${icsEscape(b.summary)}`);
    if (b.location) rawLines.push(`LOCATION:${icsEscape(b.location)}`);
    if (b.description) rawLines.push(`DESCRIPTION:${icsEscape(b.description)}`);

    const overrides = b.reminders?.overrides || [];
    overrides.forEach((rem) => {
      rawLines.push('BEGIN:VALARM');
      rawLines.push('ACTION:DISPLAY');
      rawLines.push(`TRIGGER:-PT${rem.minutes}M`);
      rawLines.push(`DESCRIPTION:${icsEscape(b.summary)}`);
      rawLines.push('END:VALARM');
    });
    rawLines.push('END:VEVENT');
  });

  rawLines.push('END:VCALENDAR');
  const foldedLines = rawLines.map(foldIcsLine);
  return `${foldedLines.join('\r\n')}\r\n`;
}
