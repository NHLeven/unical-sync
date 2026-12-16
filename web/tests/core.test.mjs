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
import { buildGoogleCalendarEvents, generateICS } from '../src/core/googleCalendar.js';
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

test('Google Calendar payload builder & ICS exporter generate valid events with RRULE, colorId, and reminders', () => {
  const plan = computeSchedulePlan(DEMO_PORTAL_DATA.courses, DEMO_PORTAL_DATA.exams, DEFAULT_SETTINGS);
  assert.equal(plan.conflicts.length, 0);
  // 6 courses, MA005 has 2 segments -> 7 class event series + 4 exams = 11 Google Calendar events
  const events = buildGoogleCalendarEvents(plan, DEFAULT_SETTINGS);
  assert.equal(events.length, 11);

  const firstClass = events.find((e) => e.kind === 'class');
  assert.equal(firstClass.body.start.timeZone, 'Asia/Ho_Chi_Minh');
  assert.equal(firstClass.body.colorId, '7');
  assert.match(firstClass.body.recurrence[0], /^RRULE:FREQ=WEEKLY;COUNT=15$/);
  assert.equal(firstClass.body.reminders.overrides.length, 2);

  const firstExam = events.find((e) => e.kind === 'exam');
  assert.equal(firstExam.body.colorId, '11');
  assert.equal(firstExam.body.reminders.overrides.length, 3);

  const ics = generateICS(plan, DEFAULT_SETTINGS);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /TZID:Asia\/Ho_Chi_Minh/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;COUNT=15/);
  assert.match(ics, /BEGIN:VALARM/);
  assert.match(ics, /END:VCALENDAR/);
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
