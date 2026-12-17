import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_SETTINGS, TIMETABLE_PRESETS, generatePeriodsFromConfig } from '../src/core/presets.js';
import {
  resolvePeriodTimeRange,
  calculateWeeksFromCredits,
  parseWeeksSpec,
  groupContiguousWeeks,
  computeSchedulePlan,
} from '../src/core/scheduler.js';
import { parsePortalInput, DEMO_PORTAL_DATA } from '../src/core/parser.js';
import {
  buildGoogleCalendarEvents,
  generateGoogleAppsScript,
  generateICS,
} from '../src/core/googleCalendar.js';
import { encodeHashPayload, decodeHashPayload, buildPortalBookmarklet } from '../src/core/bookmarklet.js';

test('Period-to-time conversion works across Vietnamese university presets', () => {
  const r1 = resolvePeriodTimeRange(1, 3, TIMETABLE_PRESETS.vn_45_0700.periods);
  assert.equal(r1.startTime, '07:00');
  assert.equal(r1.endTime, '09:25');
  assert.equal(r1.periodLabel, 'Tiết 1–3');

  const r2 = resolvePeriodTimeRange(2, 3, TIMETABLE_PRESETS.hcmut_50_0600.periods);
  assert.equal(r2.startTime, '07:00');
  assert.equal(r2.endTime, '09:50');

  const r3 = resolvePeriodTimeRange(2, 1, TIMETABLE_PRESETS.slot_fpt_ueh.periods);
  assert.equal(r3.startTime, '09:30');
  assert.equal(r3.endTime, '11:45');

  const customPeriods = generatePeriodsFromConfig({
    morningStart: '07:15',
    periodMinutes: 45,
    breakBetween: 5,
    midSessionBreak: 15,
    midSessionAfter: 2,
  });
  const rCustom = resolvePeriodTimeRange(1, 2, customPeriods);
  assert.equal(rCustom.startTime, '07:15');
  assert.equal(rCustom.endTime, '08:50');
});

test('Credit-to-weeks calculation handles LT (15/TC), TH (30/TC), and multi-session courses', () => {
  const lt3 = calculateWeeksFromCredits({ code: 'CS101', credits: 3, courseType: 'LT', numPeriods: 3 });
  assert.equal(lt3.totalPeriods, 45);
  assert.equal(lt3.calculatedWeeks, 15);

  const th1 = calculateWeeksFromCredits({ code: 'CS101-TH', credits: 1, courseType: 'TH', numPeriods: 3 });
  assert.equal(th1.totalPeriods, 30);
  assert.equal(th1.calculatedWeeks, 10);

  const multiSessions = [
    { id: 'a', code: 'MATH201', credits: 4, courseType: 'LT', numPeriods: 2, enabled: true },
    { id: 'b', code: 'MATH201', credits: 4, courseType: 'LT', numPeriods: 2, enabled: true },
  ];
  const calc = calculateWeeksFromCredits(multiSessions[0], multiSessions);
  assert.equal(calc.weeklyPeriods, 4);
  assert.equal(calc.calculatedWeeks, 15);
});

test('Vietnamese week masks, ranges, and date intervals parse into clean contiguous segments', () => {
  const mask = parseWeeksSpec('12345--8901234567', 15, '2027-01-11');
  assert.equal(mask.source, 'week_mask');
  const segs = groupContiguousWeeks(mask.weeks);
  assert.deepEqual(segs, [
    { startWeek: 1, endWeek: 5, count: 5 },
    { startWeek: 8, endWeek: 17, count: 10 },
  ]);

  const list = parseWeeksSpec('Tuần 1-6, 8-15', 15, '2027-01-11');
  assert.equal(list.source, 'week_list');
  assert.equal(list.weeks.length, 14);

  const dateRange = parseWeeksSpec('11/01/2027 - 25/04/2027', 15, '2027-01-11');
  assert.equal(dateRange.source, 'date_range');
  assert.equal(dateRange.weeks[0], 1);
  assert.equal(dateRange.weeks[dateRange.weeks.length - 1], 15);
});

test('Portal parser handles HTML tables, TSV copy-paste, and Exam tables', () => {
  const edusoftHtml = `
    <table>
      <tr><th>Mã MH</th><th>Tên môn học</th><th>STC</th><th>Nhóm</th><th>Thứ</th><th>Tiết BĐ</th><th>Số tiết</th><th>Phòng</th><th>Tuần</th></tr>
      <tr><td>IT001</td><td>Nhập môn lập trình</td><td>4</td><td>L01</td><td>Thứ 2</td><td>1</td><td>3</td><td>B4-101</td><td>123456789012345</td></tr>
      <tr><td></td><td></td><td></td><td>L01.TH</td><td>Thứ 5</td><td>6</td><td>3</td><td>PM-02</td><td>1234567890</td></tr>
    </table>
  `;
  const parsedHtml = parsePortalInput(edusoftHtml);
  assert.equal(parsedHtml.courses.length, 2);
  assert.equal(parsedHtml.courses[0].code, 'IT001');
  assert.equal(parsedHtml.courses[1].code, 'IT001');
  assert.equal(parsedHtml.courses[1].courseType, 'TH');

  const examTsv = [
    'Mã MH\tTên môn học\tSTC\tNgày thi\tGiờ thi\tSố phút\tPhòng thi\tSBD\tHình thức thi',
    'IT001\tNhập môn lập trình\t4\t15/05/2027\t07:30\t90\tC202\t045\tTự luận',
  ].join('\n');
  const parsedExam = parsePortalInput(examTsv);
  assert.equal(parsedExam.exams.length, 1);
  assert.equal(parsedExam.exams[0].date, '2027-05-15');
  assert.equal(parsedExam.exams[0].startTime, '07:30');
  assert.equal(parsedExam.exams[0].durationMinutes, 90);
});

test('Conflict detection distinguishes overlapping vs non-overlapping weeks', () => {
  const overlappingPlan = computeSchedulePlan(
    [
      { id: 'c1', code: 'A', name: 'Môn A', credits: 3, dayOfWeek: 2, startPeriod: 1, numPeriods: 3, weeksRaw: '1-10', enabled: true },
      { id: 'c2', code: 'B', name: 'Môn B', credits: 3, dayOfWeek: 2, startPeriod: 2, numPeriods: 2, weeksRaw: '5-15', enabled: true },
    ],
    [],
    DEFAULT_SETTINGS
  );
  assert.equal(overlappingPlan.conflicts.length, 1);

  const disjointPlan = computeSchedulePlan(
    [
      { id: 'c1', code: 'A', name: 'Môn A', credits: 3, dayOfWeek: 2, startPeriod: 1, numPeriods: 3, weeksRaw: '1-5', enabled: true },
      { id: 'c2', code: 'B', name: 'Môn B', credits: 3, dayOfWeek: 2, startPeriod: 2, numPeriods: 2, weeksRaw: '6-15', enabled: true },
    ],
    [],
    DEFAULT_SETTINGS
  );
  assert.equal(disjointPlan.conflicts.length, 0);
});

test('Zero-Client-ID Google Apps Script generator, RFC 3339 builder, and strict 75-octet folded ICS work cleanly', () => {
  const plan = computeSchedulePlan(DEMO_PORTAL_DATA.courses, DEMO_PORTAL_DATA.exams, DEFAULT_SETTINGS);
  assert.equal(plan.conflicts.length, 0);
  const events = buildGoogleCalendarEvents(plan, DEFAULT_SETTINGS);
  assert.equal(events.length, 11);

  const firstClass = events.find((e) => e.kind === 'class');
  assert.equal(firstClass.body.start.timeZone, 'Asia/Ho_Chi_Minh');
  assert.match(firstClass.body.start.dateTime, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+07:00$/);
  assert.equal(firstClass.body.colorId, '7');
  assert.match(firstClass.body.recurrence[0], /^RRULE:FREQ=WEEKLY;COUNT=15$/);
  assert.match(firstClass.templateUrl, /^https:\/\/calendar\.google\.com\/calendar\/render\?/);
  assert.match(firstClass.templateUrl, /recur=RRULE/);

  const firstExam = events.find((e) => e.kind === 'exam');
  assert.equal(firstExam.body.colorId, '11');
  assert.equal(firstExam.body.reminders.overrides.length, 3);

  // Compile generated Google Apps Script in-memory to prove zero syntax errors & valid embedded payload
  const scriptCode = generateGoogleAppsScript(plan, DEFAULT_SETTINGS, {
    replaceExisting: true,
    webhookSecret: 'pin_test_123',
  });
  const compiled = new Function(
    `${scriptCode}\nreturn { syncFn: typeof syncUniCalSchedule, postFn: typeof doPost, secret: WEBHOOK_SECRET, payload: EMBEDDED_PAYLOAD_ };`
  )();
  assert.equal(compiled.syncFn, 'function');
  assert.equal(compiled.postFn, 'function');
  assert.equal(compiled.secret, 'pin_test_123');
  assert.equal(compiled.payload.events.length, 11);
  assert.match(compiled.payload.events[0].startIso, /\+07:00$/);

  // Verify strict RFC 5545 .ics output: every physical line <= 75 UTF-8 octets & clean local DTSTART
  const ics = generateICS(plan, DEFAULT_SETTINGS);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;TZID=Asia\/Ho_Chi_Minh:20270111T070000\r\n/);
  assert.doesNotMatch(ics, /DTSTART;TZID=Asia\/Ho_Chi_Minh:\d+T\d+\+/);
  const encoder = new TextEncoder();
  const physicalLines = ics.split('\r\n').filter(Boolean);
  for (const line of physicalLines) {
    assert.ok(
      encoder.encode(line).length <= 75,
      `ICS line exceeded 75 UTF-8 bytes (${encoder.encode(line).length}): ${line}`
    );
  }
  const unfolded = ics.replace(/\r\n /g, '');
  assert.match(unfolded, /Cấu trúc dữ liệu và Giải thuật/);
});

test('Bookmarklet generator & URL hash payload round-trip cleanly with Vietnamese UTF-8 text', () => {
  const samplePayload = {
    source: 'chrome-extension',
    portalType: 'Edusoft / QLDT',
    rawTables: [[['Mã MH', 'Tên môn học'], ['IT003', 'Cấu trúc dữ liệu và Giải thuật']]],
  };
  const encoded = encodeHashPayload(samplePayload);
  const decoded = decodeHashPayload(`#unical_payload=${encoded}`);
  assert.deepEqual(decoded, samplePayload);

  const bm = buildPortalBookmarklet('http://localhost:5173/');
  assert.ok(bm.startsWith('javascript:'));
});

test('HCMUS two-table page ("Kết Quả Đăng Ký Học Phần") parses fractional lab periods, campuses, Tuần bắt đầu, and deduplicates cleanly', () => {
  // Simulates pressing Ctrl+A -> Ctrl+C on the exact HCMUS portal page with BOTH tables:
  // 1) "Danh sách môn học đã được duyệt" (includes unscheduled BAA00030, lacks Tuần bắt đầu & TH rows)
  // 2) "Danh sách môn học đã đăng ký" (full LT + TH rows with fractional periods and Tuần bắt đầu)
  const fullHcmusPageTsv = [
    'Kết Quả Đăng Ký Học Phần 26-27/HK1',
    'Danh sách môn học đã được duyệt',
    'Mã MH\tTên Môn Học\tLớp/Nhóm\tLoại\tLịch Học',
    'BAA00030\t\t1\t\t',
    'BAA00102\tKinh tế chính trị Mác - Lênin\t25TTH1\t\tT2(1-5)-P.cs2:E106',
    'BAA00103\tChủ nghĩa xã hội khoa học\t25CVL1\t\tT2(6-9)-P.cs2:E105',
    'MTH00044\tXác suất thống kê\t25CTT2/25CTT2A\t\tT3(1-4)-P.cs2:G201',
    'CSC10008\tMạng máy tính\t25CTT2\t\tT4(6-9)-P.cs2:D107',
    'MTH00050\tToán học tổ hợp\t25CTT2/25CTT2A\t\tT5(1-4)-P.cs2:F306',
    'PHY00002\tVật lý đại cương 2 (Điện từ - Quang)\t25CTT2\t\tT6(1-4)-P.cs2:E107',
    'BAA00104\tLịch sử Đảng Cộng sản Việt Nam\t25ICD1\t\tT7(1-4)-P.cs2:E105',
    'CSC10003\tPhương pháp lập trình hướng đối tượng\t25CTT2/25CTT2A\t\tT7(6-9)-P.cs2:E201',
    'Danh sách môn học đã đăng ký',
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

  const parsed = parsePortalInput(fullHcmusPageTsv, { portalMode: 'hcmus' });
  assert.equal(parsed.portalMeta.isHcmus, true);
  assert.equal(parsed.portalMeta.detectedCampus, 'cs2');
  assert.equal(parsed.portalMeta.detectedSemesterName, 'HK1 2026–2027');
  assert.equal(parsed.portalMeta.earliestStartDate, '2026-09-28');

  // BAA00030 skipped, 8 LT + 3 TH = 11 unique sessions (zero duplicates from Table 1!)
  assert.equal(parsed.courses.length, 11);

  const hcmusSettings = {
    ...DEFAULT_SETTINGS,
    semesterName: parsed.portalMeta.detectedSemesterName,
    semesterStartDate: parsed.portalMeta.earliestStartDate,
    presetId: 'hcmus_cs2',
    periods: TIMETABLE_PRESETS.hcmus_cs2.periods,
  };
  const plan = computeSchedulePlan(parsed.courses, [], hcmusSettings);
  assert.equal(plan.conflicts.length, 0);

  // Check BAA00102 (T2(1-5)-P.cs2:E106, starts 07/12/2026, 2 TC -> 6 weeks)
  const ktct = plan.courses.find((c) => c.code === 'BAA00102');
  assert.equal(ktct.timeRange.startTime, '07:30');
  assert.equal(ktct.timeRange.endTime, '11:50');
  assert.equal(ktct.firstDate, '2026-12-07');
  assert.equal(ktct.totalSessions, 6);

  // Check Wednesday back-to-back 2.5-period labs in PM_D202 + afternoon LT
  const oopTh = plan.courses.find((c) => c.code === 'CSC10003' && c.courseType === 'TH');
  assert.equal(oopTh.startPeriod, 1);
  assert.equal(oopTh.numPeriods, 2.5);
  assert.equal(oopTh.timeRange.startTime, '07:30');
  assert.equal(oopTh.timeRange.endTime, '09:35');
  assert.equal(oopTh.firstDate, '2026-10-14'); // Wednesday of week 12/10/2026

  const combTh = plan.courses.find((c) => c.code === 'MTH00050' && c.courseType === 'TH');
  assert.equal(combTh.startPeriod, 3.5);
  assert.equal(combTh.numPeriods, 2.5);
  assert.equal(combTh.timeRange.startTime, '09:45');
  assert.equal(combTh.timeRange.endTime, '11:50');

  // Check Thursday afternoon 8.5-10 lab with complex room name PM_B4-2_5.2
  const statTh = plan.courses.find((c) => c.code === 'MTH00044' && c.courseType === 'TH');
  assert.equal(statTh.startPeriod, 8.5);
  assert.equal(statTh.numPeriods, 2.5);
  assert.equal(statTh.timeRange.startTime, '14:55');
  assert.equal(statTh.timeRange.endTime, '17:00');
  assert.equal(statTh.room, 'PM_B4-2_5.2 (CS2)');

  // Check mixed-campus CS1 course resolves against CS1 Nguyễn Văn Cừ times (Tiết 7-9 = 12:50-15:20)
  const mixedPlan = computeSchedulePlan(
    [
      {
        id: 'cs1_test',
        code: 'CSC13002',
        name: 'Nhập môn CNPM',
        credits: 3,
        courseType: 'LT',
        dayOfWeek: 3,
        startPeriod: 7,
        numPeriods: 3,
        campus: 'cs1',
        room: 'F102 (CS1)',
        startDateOverride: '2026-09-28',
        enabled: true,
      },
    ],
    [],
    hcmusSettings
  );
  assert.equal(mixedPlan.courses[0].timeRange.startTime, '12:50');
  assert.equal(mixedPlan.courses[0].timeRange.endTime, '15:20');

  // Check staggered half-semester courses on same day/period do NOT falsely conflict
  const staggeredPlan = computeSchedulePlan(
    [
      { id: 's1', code: 'P1', name: 'Giai đoạn 1', credits: 2, dayOfWeek: 2, startPeriod: 1, numPeriods: 5, startDateOverride: '2026-09-28', enabled: true },
      { id: 's2', code: 'P2', name: 'Giai đoạn 2', credits: 2, dayOfWeek: 2, startPeriod: 1, numPeriods: 5, startDateOverride: '2026-12-07', enabled: true },
    ],
    [],
    hcmusSettings
  );
  assert.equal(staggeredPlan.conflicts.length, 0);
});

