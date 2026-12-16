// Official Google Calendar event colorIds ("1".."11")
export const GCAL_COLORS = [
  { id: '7', name: 'Peacock', viName: 'Xanh dương', hex: '#039BE5', softBg: '#E6F5FD', text: '#025E8C' },
  { id: '2', name: 'Sage', viName: 'Xanh ngọc', hex: '#33B679', softBg: '#E8F7F0', text: '#1A6E47' },
  { id: '6', name: 'Tangerine', viName: 'Cam đất', hex: '#F4511E', softBg: '#FEECE6', text: '#A52F0A' },
  { id: '9', name: 'Blueberry', viName: 'Xanh chàm', hex: '#3F51B5', softBg: '#EBEEF9', text: '#26337A' },
  { id: '10', name: 'Basil', viName: 'Xanh lá đậm', hex: '#0B8043', softBg: '#E5F4EC', text: '#07542C' },
  { id: '5', name: 'Banana', viName: 'Vàng ấm', hex: '#F6BF26', softBg: '#FEF8E4', text: '#8C6603' },
  { id: '4', name: 'Flamingo', viName: 'Hồng san hô', hex: '#E67C73', softBg: '#FCEFED', text: '#99362E' },
  { id: '3', name: 'Grape', viName: 'Tím nho', hex: '#8E24AA', softBg: '#F4E8F8', text: '#5D1470' },
  { id: '1', name: 'Lavender', viName: 'Oải hương', hex: '#7986CB', softBg: '#EFF1FA', text: '#3F4B8C' },
  { id: '8', name: 'Graphite', viName: 'Xám đá', hex: '#616161', softBg: '#F0F0F1', text: '#3B3B3D' },
  { id: '11', name: 'Tomato', viName: 'Đỏ lịch thi', hex: '#D50000', softBg: '#FDE8E8', text: '#960000' },
];

export const COURSE_COLOR_ROTATION = ['7', '2', '6', '9', '10', '4', '5', '3', '1', '8'];
export const DEFAULT_EXAM_COLOR_ID = '11';

export function getGCalColor(colorId) {
  return GCAL_COLORS.find((c) => c.id === String(colorId)) || GCAL_COLORS[0];
}

export const DAY_OPTIONS = [
  { value: 2, short: 'T2', label: 'Thứ 2', rruleDay: 'MO' },
  { value: 3, short: 'T3', label: 'Thứ 3', rruleDay: 'TU' },
  { value: 4, short: 'T4', label: 'Thứ 4', rruleDay: 'WE' },
  { value: 5, short: 'T5', label: 'Thứ 5', rruleDay: 'TH' },
  { value: 6, short: 'T6', label: 'Thứ 6', rruleDay: 'FR' },
  { value: 7, short: 'T7', label: 'Thứ 7', rruleDay: 'SA' },
  { value: 8, short: 'CN', label: 'Chủ Nhật', rruleDay: 'SU' },
];

export function getDayInfo(dayOfWeek) {
  return DAY_OPTIONS.find((d) => d.value === Number(dayOfWeek)) || DAY_OPTIONS[0];
}

export function timeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return 0;
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes) {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function generatePeriodsFromConfig({
  morningStart = '07:00',
  afternoonStart = '13:00',
  eveningStart = '17:45',
  periodMinutes = 45,
  breakBetween = 5,
  midSessionBreak = 15,
  midSessionAfter = 3,
  morningCount = 5,
  afternoonCount = 5,
  eveningCount = 4,
} = {}) {
  const periods = [];
  let num = 1;

  const fillSession = (startStr, count, session) => {
    let cursor = timeToMinutes(startStr);
    for (let i = 1; i <= count; i += 1) {
      const start = minutesToTime(cursor);
      const end = minutesToTime(cursor + periodMinutes);
      periods.push({
        period: num,
        label: `Tiết ${num}`,
        start,
        end,
        session,
      });
      num += 1;
      cursor += periodMinutes;
      if (i < count) {
        cursor += i === midSessionAfter ? midSessionBreak : breakBetween;
      }
    }
  };

  fillSession(morningStart, morningCount, 'morning');
  fillSession(afternoonStart, afternoonCount, 'afternoon');
  fillSession(eveningStart, eveningCount, 'evening');
  return periods;
}

export const TIMETABLE_PRESETS = {
  vn_45_0700: {
    id: 'vn_45_0700',
    name: 'Chuẩn 45 phút — Bắt đầu 07:00',
    subtitle: 'Phổ biến ĐHQG, KHTN, SGU, PTIT, NLU…',
    periodMinutes: 45,
    periods: [
      { period: 1, label: 'Tiết 1', start: '07:00', end: '07:45', session: 'morning' },
      { period: 2, label: 'Tiết 2', start: '07:50', end: '08:35', session: 'morning' },
      { period: 3, label: 'Tiết 3', start: '08:40', end: '09:25', session: 'morning' },
      { period: 4, label: 'Tiết 4', start: '09:40', end: '10:25', session: 'morning' },
      { period: 5, label: 'Tiết 5', start: '10:30', end: '11:15', session: 'morning' },
      { period: 6, label: 'Tiết 6', start: '13:00', end: '13:45', session: 'afternoon' },
      { period: 7, label: 'Tiết 7', start: '13:50', end: '14:35', session: 'afternoon' },
      { period: 8, label: 'Tiết 8', start: '14:40', end: '15:25', session: 'afternoon' },
      { period: 9, label: 'Tiết 9', start: '15:40', end: '16:25', session: 'afternoon' },
      { period: 10, label: 'Tiết 10', start: '16:30', end: '17:15', session: 'afternoon' },
      { period: 11, label: 'Tiết 11', start: '17:45', end: '18:30', session: 'evening' },
      { period: 12, label: 'Tiết 12', start: '18:35', end: '19:20', session: 'evening' },
      { period: 13, label: 'Tiết 13', start: '19:25', end: '20:10', session: 'evening' },
      { period: 14, label: 'Tiết 14', start: '20:15', end: '21:00', session: 'evening' },
    ],
  },
  vn_45_0730: {
    id: 'vn_45_0730',
    name: 'Chuẩn 45 phút — Bắt đầu 07:30',
    subtitle: 'UIT, ĐHQG cơ sở 2, ĐH Kinh tế, nhiều trường phía Bắc',
    periodMinutes: 45,
    periods: [
      { period: 1, label: 'Tiết 1', start: '07:30', end: '08:15', session: 'morning' },
      { period: 2, label: 'Tiết 2', start: '08:15', end: '09:00', session: 'morning' },
      { period: 3, label: 'Tiết 3', start: '09:00', end: '09:45', session: 'morning' },
      { period: 4, label: 'Tiết 4', start: '10:00', end: '10:45', session: 'morning' },
      { period: 5, label: 'Tiết 5', start: '10:45', end: '11:30', session: 'morning' },
      { period: 6, label: 'Tiết 6', start: '13:00', end: '13:45', session: 'afternoon' },
      { period: 7, label: 'Tiết 7', start: '13:45', end: '14:30', session: 'afternoon' },
      { period: 8, label: 'Tiết 8', start: '14:30', end: '15:15', session: 'afternoon' },
      { period: 9, label: 'Tiết 9', start: '15:30', end: '16:15', session: 'afternoon' },
      { period: 10, label: 'Tiết 10', start: '16:15', end: '17:00', session: 'afternoon' },
      { period: 11, label: 'Tiết 11', start: '17:45', end: '18:30', session: 'evening' },
      { period: 12, label: 'Tiết 12', start: '18:30', end: '19:15', session: 'evening' },
      { period: 13, label: 'Tiết 13', start: '19:15', end: '20:00', session: 'evening' },
      { period: 14, label: 'Tiết 14', start: '20:00', end: '20:45', session: 'evening' },
    ],
  },
  vn_50_0700: {
    id: 'vn_50_0700',
    name: 'Chuẩn 50 phút — Bắt đầu 07:00',
    subtitle: 'UEL, HUTECH, IUH, HUIT, ĐH Công Thương…',
    periodMinutes: 50,
    periods: [
      { period: 1, label: 'Tiết 1', start: '07:00', end: '07:50', session: 'morning' },
      { period: 2, label: 'Tiết 2', start: '07:50', end: '08:40', session: 'morning' },
      { period: 3, label: 'Tiết 3', start: '08:40', end: '09:30', session: 'morning' },
      { period: 4, label: 'Tiết 4', start: '09:45', end: '10:35', session: 'morning' },
      { period: 5, label: 'Tiết 5', start: '10:35', end: '11:25', session: 'morning' },
      { period: 6, label: 'Tiết 6', start: '11:25', end: '12:15', session: 'morning' },
      { period: 7, label: 'Tiết 7', start: '12:30', end: '13:20', session: 'afternoon' },
      { period: 8, label: 'Tiết 8', start: '13:20', end: '14:10', session: 'afternoon' },
      { period: 9, label: 'Tiết 9', start: '14:10', end: '15:00', session: 'afternoon' },
      { period: 10, label: 'Tiết 10', start: '15:15', end: '16:05', session: 'afternoon' },
      { period: 11, label: 'Tiết 11', start: '16:05', end: '16:55', session: 'afternoon' },
      { period: 12, label: 'Tiết 12', start: '16:55', end: '17:45', session: 'afternoon' },
      { period: 13, label: 'Tiết 13', start: '18:00', end: '18:50', session: 'evening' },
      { period: 14, label: 'Tiết 14', start: '18:50', end: '19:40', session: 'evening' },
      { period: 15, label: 'Tiết 15', start: '19:40', end: '20:30', session: 'evening' },
    ],
  },
  hcmus_cs2: {
    id: 'hcmus_cs2',
    name: 'ĐH KHTN ĐHQG-HCM (HCMUS — CS2 Linh Trung)',
    subtitle: '50p/tiết · Sáng T1–5 (07:30), Chiều T6–10 (12:40), Ca TH 2.5 tiết',
    periodMinutes: 50,
    campus: 'cs2',
    halfPeriodSlots: {
      '1-2.5': { start: '07:30', end: '09:35' },
      '3.5-5': { start: '09:45', end: '11:50' },
      '6-7.5': { start: '12:40', end: '14:45' },
      '8.5-10': { start: '14:55', end: '17:00' },
    },
    periods: [
      { period: 1, label: 'Tiết 1', start: '07:30', end: '08:20', session: 'morning' },
      { period: 2, label: 'Tiết 2', start: '08:20', end: '09:10', session: 'morning' },
      { period: 3, label: 'Tiết 3', start: '09:10', end: '10:00', session: 'morning' },
      { period: 4, label: 'Tiết 4', start: '10:10', end: '11:00', session: 'morning' },
      { period: 5, label: 'Tiết 5', start: '11:00', end: '11:50', session: 'morning' },
      { period: 6, label: 'Tiết 6', start: '12:40', end: '13:30', session: 'afternoon' },
      { period: 7, label: 'Tiết 7', start: '13:30', end: '14:20', session: 'afternoon' },
      { period: 8, label: 'Tiết 8', start: '14:20', end: '15:10', session: 'afternoon' },
      { period: 9, label: 'Tiết 9', start: '15:20', end: '16:10', session: 'afternoon' },
      { period: 10, label: 'Tiết 10', start: '16:10', end: '17:00', session: 'afternoon' },
      { period: 11, label: 'Tiết 11', start: '18:00', end: '18:50', session: 'evening' },
      { period: 12, label: 'Tiết 12', start: '18:50', end: '19:40', session: 'evening' },
      { period: 13, label: 'Tiết 13', start: '19:40', end: '20:30', session: 'evening' },
    ],
  },
  hcmus_cs1: {
    id: 'hcmus_cs1',
    name: 'ĐH KHTN ĐHQG-HCM (HCMUS — CS1 Nguyễn Văn Cừ)',
    subtitle: '50p/tiết · Sáng T1–6 (07:00), Chiều T7–12 (12:50), Tối T13–15',
    periodMinutes: 50,
    campus: 'cs1',
    halfPeriodSlots: {
      '1-2.5': { start: '07:00', end: '09:05' },
      '3.5-5': { start: '09:15', end: '11:20' },
      '4.5-6': { start: '10:05', end: '12:10' },
      '7-8.5': { start: '12:50', end: '14:55' },
      '9.5-11': { start: '15:05', end: '17:10' },
      '10.5-12': { start: '15:55', end: '18:00' },
    },
    periods: [
      { period: 1, label: 'Tiết 1', start: '07:00', end: '07:50', session: 'morning' },
      { period: 2, label: 'Tiết 2', start: '07:50', end: '08:40', session: 'morning' },
      { period: 3, label: 'Tiết 3', start: '08:40', end: '09:30', session: 'morning' },
      { period: 4, label: 'Tiết 4', start: '09:40', end: '10:30', session: 'morning' },
      { period: 5, label: 'Tiết 5', start: '10:30', end: '11:20', session: 'morning' },
      { period: 6, label: 'Tiết 6', start: '11:20', end: '12:10', session: 'morning' },
      { period: 7, label: 'Tiết 7', start: '12:50', end: '13:40', session: 'afternoon' },
      { period: 8, label: 'Tiết 8', start: '13:40', end: '14:30', session: 'afternoon' },
      { period: 9, label: 'Tiết 9', start: '14:30', end: '15:20', session: 'afternoon' },
      { period: 10, label: 'Tiết 10', start: '15:30', end: '16:20', session: 'afternoon' },
      { period: 11, label: 'Tiết 11', start: '16:20', end: '17:10', session: 'afternoon' },
      { period: 12, label: 'Tiết 12', start: '17:10', end: '18:00', session: 'afternoon' },
      { period: 13, label: 'Tiết 13', start: '18:00', end: '18:50', session: 'evening' },
      { period: 14, label: 'Tiết 14', start: '18:50', end: '19:40', session: 'evening' },
      { period: 15, label: 'Tiết 15', start: '19:40', end: '20:30', session: 'evening' },
    ],
  },
  hcmut_50_0600: {
    id: 'hcmut_50_0600',
    name: 'Bách Khoa TP.HCM (HCMUT — 50 phút)',
    subtitle: 'Tiết 1 từ 06:00, Tiết 2 từ 07:00, mỗi tiết cách nhau 10p',
    periodMinutes: 50,
    periods: [
      { period: 1, label: 'Tiết 1', start: '06:00', end: '06:50', session: 'morning' },
      { period: 2, label: 'Tiết 2', start: '07:00', end: '07:50', session: 'morning' },
      { period: 3, label: 'Tiết 3', start: '08:00', end: '08:50', session: 'morning' },
      { period: 4, label: 'Tiết 4', start: '09:00', end: '09:50', session: 'morning' },
      { period: 5, label: 'Tiết 5', start: '10:00', end: '10:50', session: 'morning' },
      { period: 6, label: 'Tiết 6', start: '11:00', end: '11:50', session: 'morning' },
      { period: 7, label: 'Tiết 7', start: '12:00', end: '12:50', session: 'afternoon' },
      { period: 8, label: 'Tiết 8', start: '13:00', end: '13:50', session: 'afternoon' },
      { period: 9, label: 'Tiết 9', start: '14:00', end: '14:50', session: 'afternoon' },
      { period: 10, label: 'Tiết 10', start: '15:00', end: '15:50', session: 'afternoon' },
      { period: 11, label: 'Tiết 11', start: '16:00', end: '16:50', session: 'afternoon' },
      { period: 12, label: 'Tiết 12', start: '17:00', end: '17:50', session: 'afternoon' },
      { period: 13, label: 'Tiết 13', start: '18:00', end: '18:50', session: 'evening' },
      { period: 14, label: 'Tiết 14', start: '18:50', end: '19:40', session: 'evening' },
      { period: 15, label: 'Tiết 15', start: '19:40', end: '20:30', session: 'evening' },
    ],
  },
  hust_45_0645: {
    id: 'hust_45_0645',
    name: 'Bách Khoa Hà Nội (HUST — 45 phút)',
    subtitle: 'Tiết 1 từ 06:45, chiều từ Tiết 7 (12:30)',
    periodMinutes: 45,
    periods: [
      { period: 1, label: 'Tiết 1', start: '06:45', end: '07:30', session: 'morning' },
      { period: 2, label: 'Tiết 2', start: '07:30', end: '08:15', session: 'morning' },
      { period: 3, label: 'Tiết 3', start: '08:25', end: '09:10', session: 'morning' },
      { period: 4, label: 'Tiết 4', start: '09:20', end: '10:05', session: 'morning' },
      { period: 5, label: 'Tiết 5', start: '10:15', end: '11:00', session: 'morning' },
      { period: 6, label: 'Tiết 6', start: '11:00', end: '11:45', session: 'morning' },
      { period: 7, label: 'Tiết 7', start: '12:30', end: '13:15', session: 'afternoon' },
      { period: 8, label: 'Tiết 8', start: '13:15', end: '14:00', session: 'afternoon' },
      { period: 9, label: 'Tiết 9', start: '14:10', end: '14:55', session: 'afternoon' },
      { period: 10, label: 'Tiết 10', start: '15:05', end: '15:50', session: 'afternoon' },
      { period: 11, label: 'Tiết 11', start: '16:00', end: '16:45', session: 'afternoon' },
      { period: 12, label: 'Tiết 12', start: '16:45', end: '17:30', session: 'afternoon' },
      { period: 13, label: 'Tiết 13', start: '17:45', end: '18:30', session: 'evening' },
      { period: 14, label: 'Tiết 14', start: '18:30', end: '19:15', session: 'evening' },
      { period: 15, label: 'Tiết 15', start: '19:25', end: '20:10', session: 'evening' },
    ],
  },
  slot_fpt_ueh: {
    id: 'slot_fpt_ueh',
    name: 'Hệ Ca / Slot (FPT FAP, UEH, TDTU)',
    subtitle: 'Mỗi ca/slot ~2 giờ 15 phút (Slot 1 → Slot 6)',
    periodMinutes: 135,
    periods: [
      { period: 1, label: 'Ca/Slot 1', start: '07:00', end: '09:15', session: 'morning' },
      { period: 2, label: 'Ca/Slot 2', start: '09:30', end: '11:45', session: 'morning' },
      { period: 3, label: 'Ca/Slot 3', start: '12:30', end: '14:45', session: 'afternoon' },
      { period: 4, label: 'Ca/Slot 4', start: '15:00', end: '17:15', session: 'afternoon' },
      { period: 5, label: 'Ca/Slot 5', start: '17:45', end: '20:00', session: 'evening' },
      { period: 6, label: 'Ca/Slot 6', start: '20:00', end: '22:15', session: 'evening' },
    ],
  },
};

export function getNextMonday(baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diff = day === 1 ? 0 : day === 0 ? 1 : 8 - day;
  d.setDate(d.getDate() + diff);
  return formatDateYMD(d);
}

export function formatDateYMD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_SETTINGS = {
  semesterName: 'HK2 2026–2027',
  semesterStartDate: '2027-01-11', // Monday
  presetId: 'vn_45_0700',
  periods: TIMETABLE_PRESETS.vn_45_0700.periods.map((p) => ({ ...p })),
  theoryPeriodsPerCredit: 15,
  practicePeriodsPerCredit: 30,
  timezone: 'Asia/Ho_Chi_Minh',
  classReminders: [30, 10], // minutes before class
  examReminders: [1440, 120, 30], // 1 day, 2 hours, 30 min before exam
  calendarName: 'Lịch học & Lịch thi — HK2 2026–2027',
  syncTarget: 'dedicated', // 'dedicated' | 'primary'
  includeCourseCodeInTitle: true,
};
