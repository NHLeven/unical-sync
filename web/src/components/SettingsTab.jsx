import React, { useState } from 'react';
import { Clock, Plus, Trash2, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { TIMETABLE_PRESETS, generatePeriodsFromConfig } from '../core/presets.js';

export default function SettingsTab({ settings, onChangeSettings }) {
  const [genCfg, setGenCfg] = useState({
    morningStart: '07:00',
    afternoonStart: '13:00',
    eveningStart: '17:45',
    periodMinutes: 45,
    breakBetween: 5,
    midSessionBreak: 15,
    midSessionAfter: 3,
    morningCount: 5,
    afternoonCount: 5,
    eveningCount: 4,
  });

  const updateSetting = (key, val) => {
    onChangeSettings({ ...settings, [key]: val });
  };

  const applyPreset = (presetId) => {
    const preset = TIMETABLE_PRESETS[presetId];
    if (!preset) return;
    onChangeSettings({
      ...settings,
      presetId,
      periods: preset.periods.map((p) => ({ ...p })),
    });
  };

  const handleRegenerate = () => {
    const newPeriods = generatePeriodsFromConfig({
      morningStart: genCfg.morningStart,
      afternoonStart: genCfg.afternoonStart,
      eveningStart: genCfg.eveningStart,
      periodMinutes: Number(genCfg.periodMinutes) || 45,
      breakBetween: Number(genCfg.breakBetween) || 0,
      midSessionBreak: Number(genCfg.midSessionBreak) || 15,
      midSessionAfter: Number(genCfg.midSessionAfter) || 3,
      morningCount: Number(genCfg.morningCount) || 5,
      afternoonCount: Number(genCfg.afternoonCount) || 5,
      eveningCount: Number(genCfg.eveningCount) || 4,
    });
    onChangeSettings({
      ...settings,
      presetId: 'custom',
      periods: newPeriods,
    });
  };

  const updatePeriodRow = (idx, field, val) => {
    const next = settings.periods.map((p, i) => (i === idx ? { ...p, [field]: val } : p));
    onChangeSettings({ ...settings, presetId: 'custom', periods: next });
  };

  const addPeriodRow = () => {
    const last = settings.periods[settings.periods.length - 1];
    const nextNum = last ? last.period + 1 : 1;
    const next = [
      ...settings.periods,
      {
        period: nextNum,
        label: `Tiết ${nextNum}`,
        start: last?.end || '21:00',
        end: '21:45',
        session: 'evening',
      },
    ];
    onChangeSettings({ ...settings, presetId: 'custom', periods: next });
  };

  const removePeriodRow = (idx) => {
    if (settings.periods.length <= 1) return;
    const next = settings.periods
      .filter((_, i) => i !== idx)
      .map((p, i) => ({ ...p, period: i + 1, label: `Tiết ${i + 1}` }));
    onChangeSettings({ ...settings, presetId: 'custom', periods: next });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Semester & Credit Rules */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Học kỳ &amp; Quy tắc quy đổi Tín chỉ → Số tuần học</h2>
            <p className="panel-desc">
              Dùng để tính chính xác ngày bắt đầu từng tuần học và tự tính số tuần khi portal không ghi chuỗi tuần
            </p>
          </div>
          <SlidersHorizontal size={18} color="#52525b" />
        </div>
        <div className="panel-body">
          <div className="form-grid-3">
            <div className="field">
              <label htmlFor="set-sem-name">Tên học kỳ</label>
              <input
                id="set-sem-name"
                className="input"
                value={settings.semesterName}
                onChange={(e) => {
                  const val = e.target.value;
                  onChangeSettings({
                    ...settings,
                    semesterName: val,
                    calendarName: `Lịch học & Lịch thi — ${val}`,
                  });
                }}
                placeholder="VD: HK2 2026–2027"
              />
            </div>
            <div className="field">
              <label htmlFor="set-sem-start">Ngày bắt đầu Tuần 1 (Thứ 2)</label>
              <input
                id="set-sem-start"
                type="date"
                className="input mono"
                value={settings.semesterStartDate}
                onChange={(e) => updateSetting('semesterStartDate', e.target.value)}
              />
              <span className="field-hint">Tự căn về Thứ 2 của tuần chứa ngày này</span>
            </div>
            <div className="field">
              <label htmlFor="set-tz">Múi giờ Google Calendar</label>
              <select
                id="set-tz"
                className="select mono"
                value={settings.timezone}
                onChange={(e) => updateSetting('timezone', e.target.value)}
              >
                <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh (GMT+7)</option>
                <option value="Asia/Bangkok">Asia/Bangkok (GMT+7)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="set-lt-ppc">Số tiết chuẩn / 1 tín chỉ Lý thuyết</label>
              <input
                id="set-lt-ppc"
                type="number"
                min="5"
                max="60"
                className="input mono"
                value={settings.theoryPeriodsPerCredit}
                onChange={(e) =>
                  updateSetting('theoryPeriodsPerCredit', Math.max(5, parseInt(e.target.value, 10) || 15))
                }
              />
              <span className="field-hint">Quy chuẩn Bộ GD&amp;ĐT: 15 tiết / 1 TC lý thuyết</span>
            </div>
            <div className="field">
              <label htmlFor="set-th-ppc">Số tiết chuẩn / 1 tín chỉ Thực hành</label>
              <input
                id="set-th-ppc"
                type="number"
                min="10"
                max="90"
                className="input mono"
                value={settings.practicePeriodsPerCredit}
                onChange={(e) =>
                  updateSetting('practicePeriodsPerCredit', Math.max(10, parseInt(e.target.value, 10) || 30))
                }
              />
              <span className="field-hint">Quy chuẩn Bộ GD&amp;ĐT: 30 tiết / 1 TC thực hành</span>
            </div>
            <div className="field">
              <label>Công thức áp dụng</label>
              <div className="preview-strip" style={{ padding: '8px 11px', fontSize: '12px' }}>
                <span className="mono">Số tuần = ⌈(STC × tiết/TC) ÷ tiết/tuần⌉</span>
              </div>
              <span className="field-hint">Nếu portal đã có chuỗi tuần (VD: 12345--890), ưu tiên dùng chuỗi đó</span>
            </div>
          </div>
        </div>
      </div>

      {/* University Timetable Presets */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Khung giờ tiết học theo trường</h2>
            <p className="panel-desc">Chọn nhanh mẫu gần giống trường bạn nhất rồi tinh chỉnh chi tiết từng tiết bên dưới</p>
          </div>
          <Clock size={18} color="#52525b" />
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="preset-grid">
            {Object.values(TIMETABLE_PRESETS).map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`preset-card ${settings.presetId === preset.id ? 'active' : ''}`}
                onClick={() => applyPreset(preset.id)}
              >
                <div className="preset-card-title">{preset.name}</div>
                <div className="preset-card-sub">{preset.subtitle}</div>
              </button>
            ))}
          </div>

          {/* Quick Generator */}
          <div
            style={{
              padding: '14px 16px',
              background: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <strong style={{ fontSize: '13px' }}>Tạo nhanh khung giờ tự động theo thông số trường bạn</strong>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleRegenerate}>
                <RotateCcw size={13} />
                Áp dụng &amp; tính lại bảng tiết
              </button>
            </div>
            <div className="form-grid-3">
              <div className="field">
                <label>Bắt đầu ca Sáng</label>
                <input
                  type="time"
                  className="input mono"
                  value={genCfg.morningStart}
                  onChange={(e) => setGenCfg({ ...genCfg, morningStart: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Bắt đầu ca Chiều</label>
                <input
                  type="time"
                  className="input mono"
                  value={genCfg.afternoonStart}
                  onChange={(e) => setGenCfg({ ...genCfg, afternoonStart: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Bắt đầu ca Tối</label>
                <input
                  type="time"
                  className="input mono"
                  value={genCfg.eveningStart}
                  onChange={(e) => setGenCfg({ ...genCfg, eveningStart: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Thời lượng 1 tiết (phút)</label>
                <input
                  type="number"
                  min="30"
                  max="180"
                  className="input mono"
                  value={genCfg.periodMinutes}
                  onChange={(e) => setGenCfg({ ...genCfg, periodMinutes: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Nghỉ giữa 2 tiết (phút)</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  className="input mono"
                  value={genCfg.breakBetween}
                  onChange={(e) => setGenCfg({ ...genCfg, breakBetween: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Nghỉ giải lao giữa ca (phút)</label>
                <input
                  type="number"
                  min="0"
                  max="45"
                  className="input mono"
                  value={genCfg.midSessionBreak}
                  onChange={(e) => setGenCfg({ ...genCfg, midSessionBreak: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Individual Period Table */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <strong style={{ fontSize: '13.5px' }}>Chi tiết giờ bắt đầu – kết thúc từng tiết ({settings.periods.length} tiết)</strong>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addPeriodRow}>
                <Plus size={14} />
                Thêm tiết
              </button>
            </div>
            <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-md)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tiết</th>
                    <th>Buổi</th>
                    <th>Giờ bắt đầu</th>
                    <th>Giờ kết thúc</th>
                    <th style={{ width: '56px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {settings.periods.map((p, idx) => (
                    <tr key={p.period}>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {p.label || `Tiết ${p.period}`}
                      </td>
                      <td>
                        <select
                          className="select"
                          style={{ width: '120px', padding: '5px 8px', fontSize: '12.5px' }}
                          value={p.session || 'morning'}
                          onChange={(e) => updatePeriodRow(idx, 'session', e.target.value)}
                        >
                          <option value="morning">Sáng</option>
                          <option value="afternoon">Chiều</option>
                          <option value="evening">Tối</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="time"
                          className="input mono"
                          style={{ width: '130px', padding: '5px 8px' }}
                          value={p.start}
                          onChange={(e) => updatePeriodRow(idx, 'start', e.target.value)}
                        />
                      </td>
                      <td>
                        <input
                          type="time"
                          className="input mono"
                          style={{ width: '130px', padding: '5px 8px' }}
                          value={p.end}
                          onChange={(e) => updatePeriodRow(idx, 'end', e.target.value)}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => removePeriodRow(idx)}
                          title="Xóa tiết"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
