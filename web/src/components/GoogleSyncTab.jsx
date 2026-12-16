import React, { useState, useMemo } from 'react';
import {
  CalendarCheck,
  Download,
  ExternalLink,
  KeyRound,
  Bell,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { getGCalColor } from '../core/presets.js';
import {
  buildGoogleCalendarEvents,
  generateICS,
  listUserCalendars,
  requestGoogleAccessToken,
  syncPlanToGoogleCalendar,
} from '../core/googleCalendar.js';

const CLASS_REMINDER_PRESETS = [
  { minutes: 5, label: '5 phút' },
  { minutes: 10, label: '10 phút' },
  { minutes: 15, label: '15 phút' },
  { minutes: 30, label: '30 phút' },
  { minutes: 60, label: '1 giờ' },
];

const EXAM_REMINDER_PRESETS = [
  { minutes: 30, label: '30 phút' },
  { minutes: 60, label: '1 giờ' },
  { minutes: 120, label: '2 giờ' },
  { minutes: 1440, label: '1 ngày' },
  { minutes: 2880, label: '2 ngày' },
  { minutes: 4320, label: '3 ngày' },
];

const CLIENT_ID_STORAGE_KEY = 'unical_google_client_id';

export default function GoogleSyncTab({ plan, settings, onChangeSettings }) {
  const [clientId, setClientId] = useState(() => {
    try {
      return localStorage.getItem(CLIENT_ID_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showGuide, setShowGuide] = useState(false);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const [replaceExisting, setReplaceExisting] = useState(true);

  const [auth, setAuth] = useState(null); // { accessToken, calendars, selectedCalendarId }
  const [authLoading, setAuthLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState(null);
  const [syncResult, setSyncResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const plannedEvents = useMemo(() => buildGoogleCalendarEvents(plan, settings), [plan, settings]);
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

  const handleSaveClientId = (val) => {
    setClientId(val);
    try {
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, val.trim());
    } catch {
      // Ignore storage errors
    }
  };

  const toggleReminder = (field, minutes) => {
    const current = settings[field] || [];
    const next = current.includes(minutes)
      ? current.filter((m) => m !== minutes)
      : [...current, minutes].sort((a, b) => a - b);
    onChangeSettings({ ...settings, [field]: next });
  };

  const handleConnectGoogle = async () => {
    setErrorMsg('');
    setSyncResult(null);
    setAuthLoading(true);
    try {
      const tokenInfo = await requestGoogleAccessToken(clientId);
      const calendars = await listUserCalendars(tokenInfo.accessToken);
      const primaryCal = calendars.find((c) => c.primary);
      setAuth({
        accessToken: tokenInfo.accessToken,
        calendars,
        primaryEmail: primaryCal?.id || 'Tài khoản Google',
        selectedCalendarId: settings.syncTarget === 'primary' ? 'primary' : '',
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSyncNow = async () => {
    if (!auth?.accessToken) return;
    setErrorMsg('');
    setSyncResult(null);
    setSyncing(true);
    setProgress({ phase: 'starting', current: 0, total: plannedEvents.length, message: 'Đang khởi tạo đồng bộ…' });

    try {
      const targetCalendarId =
        settings.syncTarget === 'primary'
          ? 'primary'
          : settings.syncTarget === 'existing'
          ? auth.selectedCalendarId
          : '';

      const res = await syncPlanToGoogleCalendar({
        accessToken: auth.accessToken,
        plan,
        settings,
        targetCalendarId,
        replaceExisting,
        onProgress: (p) => setProgress(p),
      });
      setSyncResult(res);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadICS = () => {
    const icsText = generateICS(plan, settings);
    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (settings.semesterName || 'lich-hoc')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    a.download = `unical-${slug}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const copyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(currentOrigin);
      setCopiedOrigin(true);
      setTimeout(() => setCopiedOrigin(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="sync-grid">
      {/* Left Column: Sync Config + Direct OAuth Push */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Cấu hình lịch đích &amp; Thông báo nhắc</h2>
              <p className="panel-desc">Tự phân màu từng môn học, đánh dấu đỏ lịch thi và gắn thông báo nhắc trước giờ</p>
            </div>
            <Bell size={18} color="#52525b" />
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="sync-target">Đẩy sự kiện vào</label>
                <select
                  id="sync-target"
                  className="select"
                  value={settings.syncTarget}
                  onChange={(e) => onChangeSettings({ ...settings, syncTarget: e.target.value })}
                >
                  <option value="dedicated">Tạo lịch riêng cho học kỳ (Khuyên dùng)</option>
                  <option value="primary">Lịch chính (Primary Calendar)</option>
                  {auth?.calendars?.length > 0 && <option value="existing">Chọn lịch có sẵn trong tài khoản</option>}
                </select>
              </div>
              {settings.syncTarget === 'dedicated' && (
                <div className="field">
                  <label htmlFor="sync-cal-name">Tên lịch Google Calendar</label>
                  <input
                    id="sync-cal-name"
                    className="input"
                    value={settings.calendarName}
                    onChange={(e) => onChangeSettings({ ...settings, calendarName: e.target.value })}
                  />
                </div>
              )}
              {settings.syncTarget === 'existing' && auth?.calendars && (
                <div className="field">
                  <label htmlFor="sync-existing-cal">Chọn lịch có sẵn</label>
                  <select
                    id="sync-existing-cal"
                    className="select"
                    value={auth.selectedCalendarId}
                    onChange={(e) => setAuth({ ...auth, selectedCalendarId: e.target.value })}
                  >
                    {auth.calendars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.summary} {c.primary ? '(Chính)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="field">
              <label>Nhắc trước giờ học (Popup notification)</label>
              <div className="chip-group">
                {CLASS_REMINDER_PRESETS.map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    className={`chip-toggle ${(settings.classReminders || []).includes(opt.minutes) ? 'selected' : ''}`}
                    onClick={() => toggleReminder('classReminders', opt.minutes)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label>Nhắc trước giờ thi (Popup notification)</label>
              <div className="chip-group">
                {EXAM_REMINDER_PRESETS.map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    className={`chip-toggle ${(settings.examReminders || []).includes(opt.minutes) ? 'selected' : ''}`}
                    onClick={() => toggleReminder('examReminders', opt.minutes)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={settings.includeCourseCodeInTitle}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, includeCourseCodeInTitle: e.target.checked })
                  }
                />
                <span>Hiển thị mã học phần ở đầu tiêu đề (VD: <span className="mono">[IT003]</span> Cấu trúc dữ liệu…)</span>
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                />
                <span>Tự động xóa sự kiện UniCal cũ của học kỳ này trước khi đẩy mới (tránh tạo trùng lịch)</span>
              </label>
            </div>
          </div>
        </div>

        {/* Direct Google OAuth Panel */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Đẩy trực tiếp vào Google Calendar (OAuth 2.0)</h2>
              <p className="panel-desc">Kết nối trực tiếp từ trình duyệt tới Google Calendar API v3 — dữ liệu không qua máy chủ trung gian</p>
            </div>
            <KeyRound size={18} color="#52525b" />
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="field">
              <label htmlFor="gcal-client-id">Google OAuth 2.0 Client ID (Web application)</label>
              <input
                id="gcal-client-id"
                className="input mono"
                value={clientId}
                onChange={(e) => handleSaveClientId(e.target.value)}
                placeholder="123456789012-xxxxxxxxxxxx.apps.googleusercontent.com"
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ paddingLeft: 0 }}
                  onClick={() => setShowGuide((v) => !v)}
                >
                  {showGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  Hướng dẫn tạo Google Client ID miễn phí (3 phút)
                </button>
                <span className="field-hint">
                  Origin hiện tại: <span className="mono">{currentOrigin}</span>{' '}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '2px 6px' }}
                    onClick={copyOrigin}
                  >
                    {copiedOrigin ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </span>
              </div>
            </div>

            {showGuide && (
              <div className="alert alert-info" style={{ flexDirection: 'column', gap: '8px' }}>
                <strong>Các bước tạo Google OAuth Client ID (chỉ cần làm 1 lần):</strong>
                <ol className="steps-list" style={{ color: '#0b3c9d' }}>
                  <li>
                    Truy cập <a href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com" target="_blank" rel="noreferrer">Google Cloud Console</a>, tạo 1 Project mới và bấm <strong>Enable Google Calendar API</strong>.
                  </li>
                  <li>
                    Vào <strong>OAuth consent screen</strong> → chọn <strong>External</strong> → điền tên app → ở mục <strong>Test users</strong> thêm chính email Gmail của bạn.
                  </li>
                  <li>
                    Vào <strong>Credentials → Create Credentials → OAuth client ID → Web application</strong>.
                  </li>
                  <li>
                    Ở mục <strong>Authorized JavaScript origins</strong>, thêm chính xác <span className="mono">{currentOrigin}</span> rồi bấm Create và dán Client ID vào ô trên!
                  </li>
                </ol>
              </div>
            )}

            {errorMsg && (
              <div className="alert alert-danger">
                <AlertCircle size={18} />
                <div>{errorMsg}</div>
              </div>
            )}

            {auth && (
              <div className="alert alert-success">
                <CheckCircle2 size={18} />
                <div>
                  Đã kết nối Google Calendar: <strong className="mono">{auth.primaryEmail}</strong> ({auth.calendars.length} lịch khả dụng)
                </div>
              </div>
            )}

            {syncing && progress && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px' }}>
                  <span>{progress.message}</span>
                  <span className="mono">
                    {progress.current}/{progress.total}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 15}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {syncResult && (
              <div className="alert alert-success" style={{ flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} />
                  <strong>
                    Đồng bộ thành công {syncResult.createdCount}/{syncResult.totalAttempted} chuỗi sự kiện vào “{syncResult.calendarSummary}”!
                  </strong>
                </div>
                {syncResult.deletedCount > 0 && (
                  <div style={{ fontSize: '12.5px' }}>Đã tự động dọn {syncResult.deletedCount} sự kiện cũ của học kỳ này để không bị trùng.</div>
                )}
                {syncResult.failedItems.length > 0 && (
                  <div style={{ fontSize: '12.5px', color: '#991b1b' }}>
                    {syncResult.failedItems.length} sự kiện gặp lỗi: {syncResult.failedItems.map((f) => f.label).join(', ')}
                  </div>
                )}
                <a
                  href={syncResult.calendarUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary btn-sm"
                  style={{ alignSelf: 'flex-start', textDecoration: 'none' }}
                >
                  <ExternalLink size={14} />
                  Mở Google Calendar ngay
                </a>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              {!auth ? (
                <button
                  type="button"
                  id="btn-connect-google"
                  className="btn btn-accent"
                  onClick={handleConnectGoogle}
                  disabled={authLoading || !clientId.trim()}
                >
                  <CalendarCheck size={16} />
                  {authLoading ? 'Đang mở đăng nhập Google…' : 'Đăng nhập Google Calendar'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    id="btn-push-gcal"
                    className="btn btn-accent"
                    onClick={handleSyncNow}
                    disabled={syncing || plannedEvents.length === 0}
                  >
                    <CalendarCheck size={16} />
                    {syncing
                      ? 'Đang đẩy sự kiện…'
                      : `Đẩy ${plannedEvents.length} chuỗi sự kiện lên Google Calendar`}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleConnectGoogle}
                    disabled={syncing}
                  >
                    <RefreshCw size={13} />
                    Đổi tài khoản
                  </button>
                </>
              )}

              <button
                type="button"
                id="btn-download-ics"
                className="btn btn-secondary"
                onClick={handleDownloadICS}
                disabled={plannedEvents.length === 0}
              >
                <Download size={15} />
                Tải file .ics dự phòng
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Event Payload Preview */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Xem trước sự kiện sẽ tạo ({plannedEvents.length})</h2>
            <p className="panel-desc">
              Mỗi đoạn tuần liên tục tạo 1 chuỗi lặp (RRULE) gọn gàng; mỗi môn 1 màu chuẩn Google Calendar
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowJsonPreview((v) => !v)}
          >
            <Code2 size={14} />
            {showJsonPreview ? 'Xem danh sách' : 'Xem JSON API'}
          </button>
        </div>

        <div className="panel-body" style={{ padding: showJsonPreview ? '14px' : '0' }}>
          {plannedEvents.length === 0 ? (
            <div className="empty-state">
              <h3>Chưa có sự kiện nào đang bật</h3>
              <p>Hãy nhập lịch từ portal hoặc bật lại các môn học trong tab Thời khóa biểu.</p>
            </div>
          ) : showJsonPreview ? (
            <pre
              className="mono"
              style={{
                margin: 0,
                padding: '12px',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                fontSize: '11.5px',
                overflowX: 'auto',
                maxHeight: '540px',
              }}
            >
              {JSON.stringify(
                plannedEvents.map((e) => e.body),
                null,
                2
              )}
            </pre>
          ) : (
            <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
              {plannedEvents.map((ev, idx) => {
                const color = getGCalColor(ev.body.colorId);
                const startDate = ev.body.start.dateTime.slice(0, 10);
                const startTime = ev.body.start.dateTime.slice(11, 16);
                const endTime = ev.body.end.dateTime.slice(11, 16);
                const rrule = ev.body.recurrence?.[0] || '';
                const countMatch = rrule.match(/COUNT=(\d+)/);
                const count = countMatch ? Number(countMatch[1]) : 1;

                return (
                  <div
                    key={`${ev.sourceId}_${idx}`}
                    style={{
                      padding: '12px 18px',
                      borderBottom: idx < plannedEvents.length - 1 ? '1px solid var(--border)' : 'none',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px',
                    }}
                  >
                    <span
                      style={{
                        width: '12px',
                        height: '12px',
                        borderRadius: '50%',
                        backgroundColor: color.hex,
                        marginTop: '5px',
                        flexShrink: 0,
                      }}
                      title={`Google Calendar Color #${color.id} (${color.viName})`}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '13.5px', lineHeight: 1.35 }}>
                        {ev.body.summary}
                      </div>
                      <div
                        className="mono"
                        style={{ fontSize: '12px', color: 'var(--ink-secondary)', marginTop: '3px' }}
                      >
                        {startDate} · {startTime}–{endTime}
                        {count > 1 ? ` · Lặp hàng tuần × ${count} buổi` : ' · 1 buổi'}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                        {ev.body.location && <span className="pill">{ev.body.location}</span>}
                        <span className="pill">
                          Màu: {color.viName}
                        </span>
                        <span className="pill">
                          Nhắc:{' '}
                          {(ev.body.reminders?.overrides || [])
                            .map((r) => (r.minutes >= 1440 ? `${r.minutes / 1440} ngày` : r.minutes >= 60 ? `${r.minutes / 60} giờ` : `${r.minutes}p`))
                            .join(', ') || 'Mặc định'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
