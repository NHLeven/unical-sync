import React, { useState, useMemo } from 'react';
import { X, Check } from 'lucide-react';
import { DAY_OPTIONS, GCAL_COLORS } from '../core/presets.js';
import {
  calculateWeeksFromCredits,
  parseWeeksSpec,
  resolvePeriodTimeRange,
  resolveExamTimeRange,
} from '../core/scheduler.js';

export function CourseEditorModal({ initialCourse, allCourses, settings, onSave, onClose }) {
  const isNew = !initialCourse?.id;
  const [form, setForm] = useState(() => ({
    id: initialCourse?.id || '',
    code: initialCourse?.code || '',
    name: initialCourse?.name || '',
    group: initialCourse?.group || '',
    credits: initialCourse?.credits ?? 3,
    courseType: initialCourse?.courseType || 'LT',
    dayOfWeek: initialCourse?.dayOfWeek ?? 2,
    startPeriod: initialCourse?.startPeriod ?? 1,
    numPeriods: initialCourse?.numPeriods ?? 3,
    campus: initialCourse?.campus || '',
    room: initialCourse?.room || '',
    lecturer: initialCourse?.lecturer || '',
    weeksRaw: initialCourse?.weeksRaw || '',
    startDateOverride: initialCourse?.startDateOverride || '',
    colorId: initialCourse?.colorId || '7',
    enabled: initialCourse?.enabled !== false,
    notes: initialCourse?.notes || '',
  }));

  const livePreview = useMemo(() => {
    const timeRange = resolvePeriodTimeRange(form.startPeriod, form.numPeriods, settings.periods, {
      presetId: settings.presetId,
      campus: form.campus,
    });
    const simulatedCourses = allCourses
      .filter((c) => c.id !== form.id)
      .concat([{ ...form, id: form.id || '__draft__' }]);
    const creditCalc = calculateWeeksFromCredits(form, simulatedCourses, settings);
    const parsedWeeks = parseWeeksSpec(
      form.weeksRaw,
      creditCalc.calculatedWeeks,
      form.startDateOverride || settings.semesterStartDate
    );
    return { timeRange, creditCalc, parsedWeeks };
  }, [form, allCourses, settings]);

  const update = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const parsedStart = Math.round((parseFloat(form.startPeriod) || 1) * 2) / 2;
    const parsedNum = Math.round((parseFloat(form.numPeriods) || 1) * 2) / 2;
    onSave({
      ...form,
      credits: Math.max(0.5, Number(form.credits) || 1),
      dayOfWeek: Number(form.dayOfWeek) || 2,
      startPeriod: Math.max(1, parsedStart),
      numPeriods: Math.max(0.5, parsedNum),
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="panel-title">{isNew ? 'Thêm môn học mới' : 'Chỉnh sửa buổi học'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="preview-strip">
              <div>
                <strong>Giờ quy đổi:</strong>{' '}
                <span className="mono">
                  {livePreview.timeRange.periodLabel} → {livePreview.timeRange.startTime}–
                  {livePreview.timeRange.endTime}
                </span>
              </div>
              <div>
                <strong>Số tuần:</strong>{' '}
                <span className="mono">
                  {livePreview.parsedWeeks.weeks.length} buổi{' '}
                  {livePreview.parsedWeeks.source === 'credits'
                    ? `(${livePreview.creditCalc.explanation})`
                    : '(theo chuỗi tuần portal)'}
                </span>
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="c-code">Mã học phần</label>
                <input
                  id="c-code"
                  className="input mono"
                  value={form.code}
                  onChange={(e) => update('code', e.target.value)}
                  placeholder="VD: CSC10003"
                />
              </div>
              <div className="field">
                <label htmlFor="c-group">Nhóm / Lớp</label>
                <input
                  id="c-group"
                  className="input"
                  value={form.group}
                  onChange={(e) => update('group', e.target.value)}
                  placeholder="VD: 25CTT2"
                />
              </div>
              <div className="field full">
                <label htmlFor="c-name">Tên môn học *</label>
                <input
                  id="c-name"
                  className="input"
                  required
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder="VD: Phương pháp lập trình hướng đối tượng"
                />
              </div>
              <div className="field">
                <label htmlFor="c-credits">Số tín chỉ (STC)</label>
                <input
                  id="c-credits"
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="12"
                  className="input mono"
                  value={form.credits}
                  onChange={(e) => update('credits', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="c-type">Loại học phần</label>
                <select
                  id="c-type"
                  className="select"
                  value={form.courseType}
                  onChange={(e) => update('courseType', e.target.value)}
                >
                  <option value="LT">Lý thuyết ({settings.theoryPeriodsPerCredit} tiết / TC)</option>
                  <option value="TH">Thực hành / Lab ({settings.practicePeriodsPerCredit} tiết / TC)</option>
                </select>
              </div>
            </div>

            <div className="form-grid-3">
              <div className="field">
                <label htmlFor="c-day">Thứ</label>
                <select
                  id="c-day"
                  className="select"
                  value={form.dayOfWeek}
                  onChange={(e) => update('dayOfWeek', Number(e.target.value))}
                >
                  {DAY_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-start-p">Tiết BĐ (hỗ trợ .5)</label>
                <input
                  id="c-start-p"
                  type="number"
                  step="0.5"
                  min="1"
                  max="18"
                  className="input mono"
                  value={form.startPeriod}
                  onChange={(e) => update('startPeriod', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="c-num-p">Số tiết (VD: 2.5, 4)</label>
                <input
                  id="c-num-p"
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="12"
                  className="input mono"
                  value={form.numPeriods}
                  onChange={(e) => update('numPeriods', e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="c-room">Phòng học</label>
                <input
                  id="c-room"
                  className="input"
                  value={form.room}
                  onChange={(e) => update('room', e.target.value)}
                  placeholder="VD: E106 (CS2)"
                />
              </div>
              <div className="field">
                <label htmlFor="c-campus">Khung giờ cơ sở (HCMUS)</label>
                <select
                  id="c-campus"
                  className="select"
                  value={form.campus}
                  onChange={(e) => update('campus', e.target.value)}
                >
                  <option value="">Theo khung giờ chung đang chọn</option>
                  <option value="cs2">HCMUS — CS2 Linh Trung (P.cs2)</option>
                  <option value="cs1">HCMUS — CS1 Nguyễn Văn Cừ (P.cs1)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-start-date">Tuần bắt đầu riêng (tùy chọn)</label>
                <input
                  id="c-start-date"
                  type="date"
                  className="input mono"
                  value={form.startDateOverride}
                  onChange={(e) => update('startDateOverride', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="c-lecturer">Giảng viên</label>
                <input
                  id="c-lecturer"
                  className="input"
                  value={form.lecturer}
                  onChange={(e) => update('lecturer', e.target.value)}
                  placeholder="VD: TS. Nguyễn Văn An"
                />
              </div>
              <div className="field full">
                <label htmlFor="c-weeks">Chuỗi tuần học (để trống = tự tính theo số tín chỉ &amp; số tiết)</label>
                <input
                  id="c-weeks"
                  className="input mono"
                  value={form.weeksRaw}
                  onChange={(e) => update('weeksRaw', e.target.value)}
                  placeholder="VD: 1-10 hoặc 123456789012345 hoặc để trống"
                />
              </div>
              <div className="field full">
                <label>Màu trên Google Calendar</label>
                <div className="color-picker-row">
                  {GCAL_COLORS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      className={`color-choice ${String(form.colorId) === col.id ? 'selected' : ''}`}
                      style={{ backgroundColor: col.hex }}
                      onClick={() => update('colorId', col.id)}
                      title={`${col.viName} (${col.name})`}
                    >
                      {String(form.colorId) === col.id && <Check size={13} strokeWidth={3} />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field full">
                <label htmlFor="c-notes">Ghi chú thêm</label>
                <input
                  id="c-notes"
                  className="input"
                  value={form.notes}
                  onChange={(e) => update('notes', e.target.value)}
                  placeholder="Link lớp học online, yêu cầu mang laptop..."
                />
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary">
              {isNew ? 'Thêm vào lịch' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ExamEditorModal({ initialExam, settings, onSave, onClose }) {
  const isNew = !initialExam?.id;
  const [form, setForm] = useState(() => ({
    id: initialExam?.id || '',
    code: initialExam?.code || '',
    name: initialExam?.name || '',
    credits: initialExam?.credits ?? 3,
    examType: initialExam?.examType || 'Cuối kỳ',
    date: initialExam?.date || settings.semesterStartDate,
    startTime: initialExam?.startTime || '07:30',
    durationMinutes: initialExam?.durationMinutes ?? 90,
    room: initialExam?.room || '',
    seatNumber: initialExam?.seatNumber || '',
    examSlot: initialExam?.examSlot || '',
    format: initialExam?.format || 'Thi tập trung',
    colorId: initialExam?.colorId || '11',
    enabled: initialExam?.enabled !== false,
    notes: initialExam?.notes || '',
  }));

  const resolved = useMemo(() => resolveExamTimeRange(form, settings.periods), [form, settings.periods]);
  const update = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.date) return;
    onSave({
      ...form,
      credits: Math.max(0.5, Number(form.credits) || 3),
      durationMinutes: parseInt(form.durationMinutes, 10) || 0,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h2 className="panel-title">{isNew ? 'Thêm lịch thi mới' : 'Chỉnh sửa lịch thi'}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="preview-strip">
              <div>
                <strong>Khung giờ thi:</strong>{' '}
                <span className="mono">
                  {form.date || '—'} · {resolved.startTime}–{resolved.endTime} ({resolved.durationMinutes} phút)
                </span>
              </div>
              {resolved.inferredDuration && (
                <span className="field-hint">Tự ước tính thời lượng theo {form.credits} TC</span>
              )}
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="e-code">Mã học phần</label>
                <input
                  id="e-code"
                  className="input mono"
                  value={form.code}
                  onChange={(e) => update('code', e.target.value)}
                  placeholder="VD: IT003"
                />
              </div>
              <div className="field">
                <label htmlFor="e-type">Kỳ thi</label>
                <select
                  id="e-type"
                  className="select"
                  value={form.examType}
                  onChange={(e) => update('examType', e.target.value)}
                >
                  <option value="Cuối kỳ">Cuối kỳ</option>
                  <option value="Giữa kỳ">Giữa kỳ</option>
                  <option value="Thực hành">Thực hành</option>
                  <option value="Vấn đáp">Vấn đáp / Bảo vệ</option>
                </select>
              </div>
              <div className="field full">
                <label htmlFor="e-name">Tên môn thi *</label>
                <input
                  id="e-name"
                  className="input"
                  required
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder="VD: Cấu trúc dữ liệu và Giải thuật"
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="field">
                <label htmlFor="e-date">Ngày thi *</label>
                <input
                  id="e-date"
                  type="date"
                  required
                  className="input mono"
                  value={form.date}
                  onChange={(e) => update('date', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="e-time">Giờ bắt đầu</label>
                <input
                  id="e-time"
                  type="time"
                  className="input mono"
                  value={form.startTime}
                  onChange={(e) => update('startTime', e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="e-dur">Thời lượng (phút)</label>
                <input
                  id="e-dur"
                  type="number"
                  min="0"
                  max="300"
                  className="input mono"
                  value={form.durationMinutes}
                  onChange={(e) => update('durationMinutes', e.target.value)}
                  placeholder="0 = tự suy theo TC"
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="field">
                <label htmlFor="e-room">Phòng thi</label>
                <input
                  id="e-room"
                  className="input"
                  value={form.room}
                  onChange={(e) => update('room', e.target.value)}
                  placeholder="VD: C204"
                />
              </div>
              <div className="field">
                <label htmlFor="e-seat">SBD / Vị trí</label>
                <input
                  id="e-seat"
                  className="input"
                  value={form.seatNumber}
                  onChange={(e) => update('seatNumber', e.target.value)}
                  placeholder="VD: SBD 042"
                />
              </div>
              <div className="field">
                <label htmlFor="e-credits">Số tín chỉ</label>
                <input
                  id="e-credits"
                  type="number"
                  step="0.5"
                  min="0.5"
                  className="input mono"
                  value={form.credits}
                  onChange={(e) => update('credits', e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="e-slot">Ca thi</label>
                <input
                  id="e-slot"
                  className="input"
                  value={form.examSlot}
                  onChange={(e) => update('examSlot', e.target.value)}
                  placeholder="VD: Ca 1"
                />
              </div>
              <div className="field">
                <label htmlFor="e-format">Hình thức thi</label>
                <input
                  id="e-format"
                  className="input"
                  value={form.format}
                  onChange={(e) => update('format', e.target.value)}
                  placeholder="VD: Tự luận / Trắc nghiệm"
                />
              </div>
              <div className="field full">
                <label>Màu trên Google Calendar</label>
                <div className="color-picker-row">
                  {GCAL_COLORS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      className={`color-choice ${String(form.colorId) === col.id ? 'selected' : ''}`}
                      style={{ backgroundColor: col.hex }}
                      onClick={() => update('colorId', col.id)}
                      title={`${col.viName} (${col.name})`}
                    >
                      {String(form.colorId) === col.id && <Check size={13} strokeWidth={3} />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field full">
                <label htmlFor="e-notes">Ghi chú thi</label>
                <input
                  id="e-notes"
                  className="input"
                  value={form.notes}
                  onChange={(e) => update('notes', e.target.value)}
                  placeholder="VD: Được mang bảng công thức, nhớ thẻ sinh viên..."
                />
              </div>
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Hủy
            </button>
            <button type="submit" className="btn btn-primary">
              {isNew ? 'Thêm lịch thi' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
