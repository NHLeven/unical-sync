import React, { useState, useMemo, useEffect } from 'react';
import {
  CalendarDays,
  DownloadCloud,
  SlidersHorizontal,
  CalendarCheck,
  Plus,
  Pencil,
  Trash2,
  AlertTriangle,
  LayoutGrid,
  List,
  GraduationCap,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  GCAL_COLORS,
  TIMETABLE_PRESETS,
  getGCalColor,
} from './core/presets.js';
import { computeSchedulePlan } from './core/scheduler.js';
import { DEMO_PORTAL_DATA, makeId, parsePortalInput } from './core/parser.js';
import { decodeHashPayload } from './core/bookmarklet.js';
import TimetableGrid from './components/TimetableGrid.jsx';
import { CourseEditorModal, ExamEditorModal } from './components/CourseEditorModal.jsx';
import PortalImportTab from './components/PortalImportTab.jsx';
import SettingsTab from './components/SettingsTab.jsx';
import GoogleSyncTab from './components/GoogleSyncTab.jsx';

const STORAGE_KEY = 'unical_sync_workspace_v1';

function loadSavedWorkspace() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.courses) && Array.isArray(parsed.exams)) {
      return parsed;
    }
  } catch {
    // Fallback to demo state
  }
  return null;
}

export default function App() {
  const initial = useMemo(() => loadSavedWorkspace(), []);

  const [courses, setCourses] = useState(() => initial?.courses || DEMO_PORTAL_DATA.courses);
  const [exams, setExams] = useState(() => initial?.exams || DEMO_PORTAL_DATA.exams);
  const [settings, setSettings] = useState(() =>
    initial?.settings ? { ...DEFAULT_SETTINGS, ...initial.settings } : DEFAULT_SETTINGS
  );

  const [activeTab, setActiveTab] = useState('schedule'); // 'schedule' | 'import' | 'settings' | 'sync'
  const [preferredPortalMode, setPreferredPortalMode] = useState('auto'); // 'auto' | 'hcmus'
  const [scheduleSubView, setScheduleSubView] = useState('grid'); // 'grid' | 'courses' | 'exams'
  const [editingCourse, setEditingCourse] = useState(null);
  const [editingExam, setEditingExam] = useState(null);
  const [banner, setBanner] = useState(null);

  const applyDetectedPortalSettings = (portalMeta) => {
    if (!portalMeta?.isHcmus) return;
    setSettings((prev) => {
      const targetPresetId = portalMeta.detectedCampus === 'cs1' ? 'hcmus_cs1' : 'hcmus_cs2';
      const preset = TIMETABLE_PRESETS[targetPresetId];
      const nextSemName = portalMeta.detectedSemesterName || prev.semesterName;
      return {
        ...prev,
        presetId: targetPresetId,
        periods: preset ? preset.periods.map((p) => ({ ...p })) : prev.periods,
        semesterStartDate: portalMeta.earliestStartDate || prev.semesterStartDate,
        semesterName: nextSemName,
        calendarName: portalMeta.detectedSemesterName
          ? `Lịch học & Lịch thi HCMUS — ${nextSemName}`
          : prev.calendarName,
      };
    });
  };

  const handleSelectHcmusPreset = (campus = 'cs2') => {
    const targetPresetId = campus === 'cs1' ? 'hcmus_cs1' : 'hcmus_cs2';
    const preset = TIMETABLE_PRESETS[targetPresetId];
    if (!preset) return;
    setSettings((prev) => ({
      ...prev,
      presetId: targetPresetId,
      periods: preset.periods.map((p) => ({ ...p })),
    }));
  };

  // Persist workspace to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ courses, exams, settings }));
    } catch {
      // Ignore quota errors
    }
  }, [courses, exams, settings]);

  // Auto-receive portal payload from Bookmarklet or Chrome Extension via URL hash or postMessage
  useEffect(() => {
    const ingestIncomingPayload = (payload) => {
      if (!payload) return;
      const parsed = parsePortalInput(payload);
      if (parsed.courses.length === 0 && parsed.exams.length === 0) return;

      applyDetectedPortalSettings(parsed.portalMeta);
      if (parsed.portalMeta?.isHcmus) {
        setPreferredPortalMode('hcmus');
      }

      if (parsed.courses.length > 0 && parsed.exams.length > 0) {
        setCourses(parsed.courses);
        setExams(parsed.exams);
      } else if (parsed.courses.length > 0) {
        setCourses(parsed.courses);
        setExams((prev) => prev.filter((e) => !String(e.id || '').startsWith('demo_')));
      } else if (parsed.exams.length > 0) {
        setExams(parsed.exams);
        setCourses((prev) => prev.filter((c) => !String(c.id || '').startsWith('demo_')));
      }

      setActiveTab('schedule');
      setScheduleSubView(parsed.courses.length > 0 ? 'grid' : 'exams');
      setBanner({
        type: 'success',
        text: `Đã nhận trực tiếp từ ${parsed.portalMeta?.portalType || 'Portal'}: ${parsed.courses.length} buổi học và ${parsed.exams.length} lịch thi.`,
      });
    };

    const checkHash = () => {
      const payload = decodeHashPayload(window.location.hash);
      if (payload) {
        ingestIncomingPayload(payload);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };

    const onMessage = (event) => {
      if (event?.data?.type === 'UNICAL_PORTAL_PAYLOAD' && event.data.payload) {
        ingestIncomingPayload(event.data.payload);
      }
    };

    checkHash();
    window.addEventListener('hashchange', checkHash);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('hashchange', checkHash);
      window.removeEventListener('message', onMessage);
    };
  }, []);

  const plan = useMemo(() => computeSchedulePlan(courses, exams, settings), [courses, exams, settings]);

  const handleImportResult = (parsed, { merge = false } = {}) => {
    applyDetectedPortalSettings(parsed.portalMeta);
    if (parsed.portalMeta?.isHcmus) {
      setPreferredPortalMode('hcmus');
    }

    if (merge) {
      if (parsed.courses.length > 0) {
        setCourses((prev) => [...prev.filter((c) => !String(c.id || '').startsWith('demo_')), ...parsed.courses]);
      }
      if (parsed.exams.length > 0) {
        setExams((prev) => [...prev.filter((e) => !String(e.id || '').startsWith('demo_')), ...parsed.exams]);
      }
    } else {
      if (parsed.courses.length > 0) setCourses(parsed.courses);
      if (parsed.exams.length > 0) setExams(parsed.exams);
      if (parsed.courses.length > 0 && parsed.exams.length === 0 && parsed.source !== 'demo') {
        setExams((prev) => prev.filter((e) => !String(e.id || '').startsWith('demo_')));
      }
    }
    setBanner({
      type: 'success',
      text: `Đã cập nhật ${parsed.courses.length} buổi học và ${parsed.exams.length} lịch thi${
        parsed.portalMeta?.isHcmus ? ` · Đã tự động áp dụng khung giờ ${parsed.portalMeta.portalType}` : ''
      }.`,
    });
    setActiveTab('schedule');
    if (parsed.courses.length === 0 && parsed.exams.length > 0) {
      setScheduleSubView('exams');
    }
  };

  const handleSaveCourse = (draft) => {
    if (draft.id) {
      setCourses((prev) => prev.map((c) => (c.id === draft.id ? { ...c, ...draft } : c)));
    } else {
      setCourses((prev) => [...prev, { ...draft, id: makeId('course') }]);
    }
    setEditingCourse(null);
  };

  const handleDeleteCourse = (id) => {
    setCourses((prev) => prev.filter((c) => c.id !== id));
  };

  const handleToggleCourse = (id) => {
    setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, enabled: c.enabled === false } : c)));
  };

  const cycleCourseColor = (course) => {
    const idx = GCAL_COLORS.findIndex((c) => c.id === String(course.colorId));
    const nextColor = GCAL_COLORS[(idx + 1) % GCAL_COLORS.length].id;
    setCourses((prev) =>
      prev.map((c) =>
        c.id === course.id || (course.code && c.code === course.code)
          ? { ...c, colorId: nextColor }
          : c
      )
    );
  };

  const handleSaveExam = (draft) => {
    if (draft.id) {
      setExams((prev) => prev.map((e) => (e.id === draft.id ? { ...e, ...draft } : e)));
    } else {
      setExams((prev) => [...prev, { ...draft, id: makeId('exam') }]);
    }
    setEditingExam(null);
  };

  const handleDeleteExam = (id) => {
    setExams((prev) => prev.filter((e) => e.id !== id));
  };

  const handleToggleExam = (id) => {
    setExams((prev) => prev.map((e) => (e.id === id ? { ...e, enabled: e.enabled === false } : e)));
  };

  const sortedExams = useMemo(
    () => [...plan.exams].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))),
    [plan.exams]
  );

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <CalendarDays size={20} />
            </div>
            <div>
              <h1 className="brand-title">UniCal Sync</h1>
              <p className="brand-subtitle">
                Portal Lịch học &amp; Lịch thi → Quy đổi tín chỉ &amp; tiết → Google Calendar
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="semester-chip" title="Chỉnh sửa trong tab Khung giờ tiết & Tín chỉ">
              <strong>{settings.semesterName}</strong>
              <span>·</span>
              <span className="mono">Tuần 1: {settings.semesterStartDate}</span>
            </div>
            <button
              type="button"
              id="btn-top-sync"
              className="btn btn-accent"
              onClick={() => setActiveTab('sync')}
            >
              <CalendarCheck size={16} />
              Đẩy lên Google Calendar ({plan.stats.totalGoogleEvents})
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {/* Global Notification Banner */}
        {banner && (
          <div className={`alert ${banner.type === 'success' ? 'alert-success' : 'alert-info'}`}>
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
            <div style={{ flex: 1 }}>{banner.text}</div>
            <button type="button" className="icon-btn" onClick={() => setBanner(null)} aria-label="Đóng thông báo">
              <X size={15} />
            </button>
          </div>
        )}

        {/* Conflict Warning Banner */}
        {plan.conflicts.length > 0 && (
          <div className="alert alert-warning">
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <strong>Phát hiện {plan.conflicts.length} xung đột lịch cần kiểm tra:</strong>
              {plan.conflicts.map((cf, i) => (
                <span key={i} style={{ fontSize: '12.5px' }}>
                  • {cf.message}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Compact Metrics Strip */}
        <section className="metrics-strip" aria-label="Thống kê học kỳ">
          <div className="metric-tile">
            <span className="metric-label">Tổng số tín chỉ</span>
            <div className="metric-value mono">
              {plan.stats.totalCredits} <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink-secondary)' }}>TC</span>
            </div>
            <span className="metric-sub">{plan.stats.uniqueCoursesCount} học phần đang bật</span>
          </div>
          <div className="metric-tile">
            <span className="metric-label">Khối lượng tuần</span>
            <div className="metric-value mono">
              {plan.stats.totalWeeklyPeriods} <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink-secondary)' }}>tiết/tuần</span>
            </div>
            <span className="metric-sub">{plan.stats.activeSessionsCount} buổi học cố định</span>
          </div>
          <div className="metric-tile">
            <span className="metric-label">Tổng buổi cả kỳ</span>
            <div className="metric-value mono">{plan.stats.totalClassOccurrences}</div>
            <span className="metric-sub">Gom thành {plan.stats.totalClassEvents} chuỗi lặp tuần</span>
          </div>
          <div className="metric-tile">
            <span className="metric-label">Lịch thi</span>
            <div className="metric-value mono">{plan.stats.totalExamEvents}</div>
            <span className="metric-sub">
              {plan.conflicts.length === 0 ? 'Không trùng lịch học/thi' : `${plan.conflicts.length} cảnh báo trùng giờ`}
            </span>
          </div>
        </section>

        {/* Main Workspace Tabs */}
        <nav className="nav-bar" aria-label="Điều hướng chính">
          <div className="tab-list" role="tablist">
            <button
              type="button"
              role="tab"
              id="tab-schedule"
              aria-selected={activeTab === 'schedule'}
              className={`tab-btn ${activeTab === 'schedule' ? 'active' : ''}`}
              onClick={() => setActiveTab('schedule')}
            >
              <CalendarDays size={16} />
              Thời khóa biểu &amp; Lịch thi
              <span className="tab-count">{plan.courses.length + plan.exams.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="tab-import"
              aria-selected={activeTab === 'import'}
              className={`tab-btn ${activeTab === 'import' ? 'active' : ''}`}
              onClick={() => setActiveTab('import')}
            >
              <DownloadCloud size={16} />
              Lấy lịch từ Portal
            </button>
            <button
              type="button"
              role="tab"
              id="tab-settings"
              aria-selected={activeTab === 'settings'}
              className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <SlidersHorizontal size={16} />
              Khung giờ tiết &amp; Tín chỉ
            </button>
            <button
              type="button"
              role="tab"
              id="tab-sync"
              aria-selected={activeTab === 'sync'}
              className={`tab-btn ${activeTab === 'sync' ? 'active' : ''}`}
              onClick={() => setActiveTab('sync')}
            >
              <CalendarCheck size={16} />
              Đồng bộ Google Calendar
              <span className="tab-count">{plan.stats.totalGoogleEvents}</span>
            </button>
          </div>
        </nav>

        {/* Tab 1: Schedule & Exams */}
        {activeTab === 'schedule' && (
          <section className="panel">
            <div className="panel-header">
              <div className="segmented" role="tablist">
                <button
                  type="button"
                  id="subtab-grid"
                  className={scheduleSubView === 'grid' ? 'active' : ''}
                  onClick={() => setScheduleSubView('grid')}
                >
                  <LayoutGrid size={14} />
                  Lưới tuần (T2–CN)
                </button>
                <button
                  type="button"
                  id="subtab-courses"
                  className={scheduleSubView === 'courses' ? 'active' : ''}
                  onClick={() => setScheduleSubView('courses')}
                >
                  <List size={14} />
                  Môn học ({plan.courses.length})
                </button>
                <button
                  type="button"
                  id="subtab-exams"
                  className={scheduleSubView === 'exams' ? 'active' : ''}
                  onClick={() => setScheduleSubView('exams')}
                >
                  <GraduationCap size={14} />
                  Lịch thi ({plan.exams.length})
                </button>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {scheduleSubView === 'exams' ? (
                  <button
                    type="button"
                    id="btn-add-exam"
                    className="btn btn-primary btn-sm"
                    onClick={() => setEditingExam({})}
                  >
                    <Plus size={14} />
                    Thêm lịch thi
                  </button>
                ) : (
                  <button
                    type="button"
                    id="btn-add-course"
                    className="btn btn-primary btn-sm"
                    onClick={() => setEditingCourse({})}
                  >
                    <Plus size={14} />
                    Thêm môn học
                  </button>
                )}
                <button
                  type="button"
                  id="btn-quick-hcmus"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setPreferredPortalMode('hcmus');
                    handleSelectHcmusPreset('cs2');
                    setActiveTab('import');
                  }}
                >
                  <GraduationCap size={14} />
                  Tạo lịch HCMUS
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActiveTab('import')}
                >
                  <DownloadCloud size={14} />
                  Nhập từ Portal
                </button>
              </div>
            </div>

            {/* Subview: Weekly Timetable Grid */}
            {scheduleSubView === 'grid' && (
              <div style={{ paddingTop: '16px' }}>
                {plan.courses.length === 0 ? (
                  <div className="empty-state">
                    <h3>Chưa có buổi học nào</h3>
                    <p>Hãy dùng Bookmarklet/Extension để quét từ portal trường hoặc bấm Thêm môn học.</p>
                    <button type="button" className="btn btn-primary" onClick={() => setActiveTab('import')}>
                      Lấy lịch từ Portal
                    </button>
                  </div>
                ) : (
                  <TimetableGrid
                    courses={plan.courses}
                    semesterStartDate={settings.semesterStartDate}
                    onSelectCourse={(c) => setEditingCourse(c)}
                  />
                )}
              </div>
            )}

            {/* Subview: Courses Table */}
            {scheduleSubView === 'courses' && (
              <div className="table-wrap">
                {plan.courses.length === 0 ? (
                  <div className="empty-state">
                    <h3>Danh sách môn học đang trống</h3>
                    <p>Thêm môn học thủ công hoặc lấy tự động từ trang portal của trường.</p>
                  </div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '40px' }}>Bật</th>
                        <th style={{ width: '44px' }}>Màu</th>
                        <th>Học phần</th>
                        <th>Tín chỉ</th>
                        <th>Thứ &amp; Tiết</th>
                        <th>Giờ quy đổi</th>
                        <th>Tuần học &amp; Số buổi</th>
                        <th>Phòng / GV</th>
                        <th style={{ width: '82px' }}>Sửa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.courses.map((course) => {
                        const color = getGCalColor(course.colorId);
                        return (
                          <tr key={course.id} className={course.enabled === false ? 'row-disabled' : ''}>
                            <td>
                              <input
                                type="checkbox"
                                checked={course.enabled !== false}
                                onChange={() => handleToggleCourse(course.id)}
                                aria-label={`Bật/tắt ${course.name}`}
                              />
                            </td>
                            <td>
                              <button
                                type="button"
                                className="color-swatch-btn"
                                style={{ backgroundColor: color.hex }}
                                onClick={() => cycleCourseColor(course)}
                                title={`Màu Google Calendar: ${color.viName} (bấm để đổi nhanh)`}
                              />
                            </td>
                            <td>
                              <div style={{ fontWeight: 700, lineHeight: 1.3 }}>
                                {course.code && <span className="mono" style={{ marginRight: '6px', color: 'var(--ink-secondary)' }}>{course.code}</span>}
                                {course.name}
                              </div>
                              <div style={{ display: 'flex', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                                <span className={`pill ${course.courseType === 'TH' ? 'pill-th' : 'pill-lt'}`}>
                                  {course.courseType === 'TH' ? 'Thực hành' : 'Lý thuyết'}
                                </span>
                                {course.group && <span className="pill">{course.group}</span>}
                              </div>
                            </td>
                            <td className="mono" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {course.credits} TC
                            </td>
                            <td style={{ whiteSpace: 'nowrap' }}>
                              <div style={{ fontWeight: 600 }}>{course.dayInfo.label}</div>
                              <div className="mono" style={{ fontSize: '12px', color: 'var(--ink-secondary)' }}>
                                {course.timeRange.periodLabel} ({course.numPeriods} tiết)
                              </div>
                            </td>
                            <td className="mono" style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                              {course.timeRange.startTime} – {course.timeRange.endTime}
                            </td>
                            <td>
                              <div className="mono" style={{ fontWeight: 600, fontSize: '12.5px' }}>
                                {course.weeksLabel} ({course.totalSessions} buổi)
                              </div>
                              {course.firstDate && (
                                <div className="mono" style={{ fontSize: '11.5px', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                                  {course.firstDate} → {course.lastDate}
                                </div>
                              )}
                              {course.weeksSource === 'credits' && (
                                <div style={{ marginTop: '3px' }}>
                                  <span className="pill pill-auto" title={course.creditCalc.explanation}>
                                    Tự tính: {course.creditCalc.explanation}
                                  </span>
                                </div>
                              )}
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{course.room || '—'}</div>
                              {course.lecturer && (
                                <div style={{ fontSize: '12px', color: 'var(--ink-secondary)' }}>{course.lecturer}</div>
                              )}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '4px' }}>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  onClick={() => setEditingCourse(course)}
                                  title="Chỉnh sửa"
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn danger"
                                  onClick={() => handleDeleteCourse(course.id)}
                                  title="Xóa"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* Subview: Exams Table */}
            {scheduleSubView === 'exams' && (
              <div className="table-wrap">
                {sortedExams.length === 0 ? (
                  <div className="empty-state">
                    <h3>Chưa có lịch thi nào</h3>
                    <p>Quét trang Lịch thi của portal bằng Extension/Bookmarklet hoặc bấm Thêm lịch thi.</p>
                  </div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: '40px' }}>Bật</th>
                        <th>Môn thi</th>
                        <th>Ngày thi</th>
                        <th>Giờ thi &amp; Thời lượng</th>
                        <th>Phòng / SBD</th>
                        <th>Hình thức</th>
                        <th style={{ width: '82px' }}>Sửa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedExams.map((exam) => {
                        const color = getGCalColor(exam.colorId);
                        return (
                          <tr key={exam.id} className={exam.enabled === false ? 'row-disabled' : ''}>
                            <td>
                              <input
                                type="checkbox"
                                checked={exam.enabled !== false}
                                onChange={() => handleToggleExam(exam.id)}
                                aria-label={`Bật/tắt thi ${exam.name}`}
                              />
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span
                                  style={{
                                    width: '10px',
                                    height: '10px',
                                    borderRadius: '50%',
                                    backgroundColor: color.hex,
                                    flexShrink: 0,
                                  }}
                                />
                                <div>
                                  <div style={{ fontWeight: 700 }}>
                                    {exam.code && <span className="mono" style={{ marginRight: '6px', color: 'var(--ink-secondary)' }}>{exam.code}</span>}
                                    {exam.name}
                                  </div>
                                  <div style={{ display: 'flex', gap: '6px', marginTop: '3px' }}>
                                    <span className="pill pill-exam">{exam.examType}</span>
                                    <span className="pill mono">{exam.credits} TC</span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="mono" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {exam.date || 'Chưa rõ'}
                            </td>
                            <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                              <div style={{ fontWeight: 600 }}>
                                {exam.timeRange.startTime} – {exam.timeRange.endTime}
                              </div>
                              <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
                                {exam.timeRange.durationMinutes} phút
                                {exam.examSlot ? ` · ${exam.examSlot}` : ''}
                              </div>
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{exam.room || '—'}</div>
                              {exam.seatNumber && (
                                <div className="mono" style={{ fontSize: '12px', color: 'var(--ink-secondary)' }}>
                                  {exam.seatNumber}
                                </div>
                              )}
                            </td>
                            <td>
                              <div>{exam.format || '—'}</div>
                              {exam.notes && (
                                <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>{exam.notes}</div>
                              )}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '4px' }}>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  onClick={() => setEditingExam(exam)}
                                  title="Chỉnh sửa"
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn danger"
                                  onClick={() => handleDeleteExam(exam.id)}
                                  title="Xóa"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Import from Portal */}
        {activeTab === 'import' && (
          <PortalImportTab
            initialPortalMode={preferredPortalMode}
            onImportResult={handleImportResult}
            onSelectHcmusPreset={handleSelectHcmusPreset}
          />
        )}

        {/* Tab 3: Period Timetable & Credits Settings */}
        {activeTab === 'settings' && (
          <SettingsTab settings={settings} onChangeSettings={setSettings} />
        )}

        {/* Tab 4: Google Calendar Sync */}
        {activeTab === 'sync' && (
          <GoogleSyncTab plan={plan} settings={settings} onChangeSettings={setSettings} />
        )}
      </main>

      {/* Modals */}
      {editingCourse !== null && (
        <CourseEditorModal
          initialCourse={editingCourse}
          allCourses={courses}
          settings={settings}
          onSave={handleSaveCourse}
          onClose={() => setEditingCourse(null)}
        />
      )}

      {editingExam !== null && (
        <ExamEditorModal
          initialExam={editingExam}
          settings={settings}
          onSave={handleSaveExam}
          onClose={() => setEditingExam(null)}
        />
      )}
    </div>
  );
}
