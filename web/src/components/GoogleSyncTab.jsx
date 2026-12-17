import React, { useState, useMemo } from 'react';
import {
  CalendarCheck,
  Download,
  ExternalLink,
  Bell,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  CheckCircle2,
  AlertCircle,
  Terminal,
  Zap,
  FileSpreadsheet,
  CalendarPlus,
} from 'lucide-react';
import { getGCalColor } from '../core/presets.js';
import {
  buildGoogleCalendarEvents,
  generateGoogleAppsScript,
  generateICS,
  pushViaAppsScriptWebhook,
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

const WEBHOOK_URL_STORAGE_KEY = 'unical_gas_webhook_url';
const WEBHOOK_SECRET_STORAGE_KEY = 'unical_gas_webhook_secret';

function getOrCreateWebhookSecret() {
  try {
    const existing = localStorage.getItem(WEBHOOK_SECRET_STORAGE_KEY);
    if (existing) return existing;
    const generated = `unical_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem(WEBHOOK_SECRET_STORAGE_KEY, generated);
    return generated;
  } catch {
    return '';
  }
}

export default function GoogleSyncTab({ plan, settings, onChangeSettings }) {
  const [syncMethod, setSyncMethod] = useState('gas'); // 'gas' | 'ics'
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [showScriptCode, setShowScriptCode] = useState(false);
  const [showWebhookBox, setShowWebhookBox] = useState(false);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  const [webhookUrl, setWebhookUrl] = useState(() => {
    try {
      return localStorage.getItem(WEBHOOK_URL_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [webhookSecret] = useState(() => getOrCreateWebhookSecret());

  const [pushing, setPushing] = useState(false);
  const [statusBanner, setStatusBanner] = useState(null); // { type: 'ok'|'err'|'info', text, calendarUrl? }

  const plannedEvents = useMemo(() => buildGoogleCalendarEvents(plan, settings), [plan, settings]);

  const appsScriptCode = useMemo(
    () =>
      generateGoogleAppsScript(plan, settings, {
        replaceExisting,
        webhookSecret,
      }),
    [plan, settings, replaceExisting, webhookSecret]
  );

  const toggleReminder = (field, minutes) => {
    const current = settings[field] || [];
    const next = current.includes(minutes)
      ? current.filter((m) => m !== minutes)
      : [...current, minutes].sort((a, b) => a - b);
    onChangeSettings({ ...settings, [field]: next });
  };

  const handleSaveWebhookUrl = (val) => {
    setWebhookUrl(val);
    try {
      localStorage.setItem(WEBHOOK_URL_STORAGE_KEY, val.trim());
    } catch {
      // Ignore storage errors
    }
  };

  const copyScriptToClipboard = async ({ openPortal = false } = {}) => {
    setStatusBanner(null);
    let copied = false;
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      copied = true;
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2800);
    } catch {
      setShowScriptCode(true);
    }

    if (openPortal) {
      window.open('https://script.google.com/home/start', '_blank', 'noopener,noreferrer');
    }

    if (copied) {
      setStatusBanner({
        type: 'ok',
        text: openPortal
          ? `Đã copy mã Apps Script (${plannedEvents.length} chuỗi sự kiện) và mở script.google.com! Hãy bấm "+ Dự án mới", dán mã (Ctrl+A → Ctrl+V), lưu (Ctrl+S) và bấm ▶ Chạy (Run).`
          : `Đã copy mã Apps Script (${plannedEvents.length} chuỗi sự kiện) vào Clipboard!`,
      });
    } else {
      setStatusBanner({
        type: 'info',
        text: 'Trình duyệt không cho copy tự động — mình đã mở khung mã Script bên dưới, bạn chỉ cần bôi đen và nhấn Ctrl+C.',
      });
    }
  };

  const handleDownloadScriptFile = () => {
    const blob = new Blob([appsScriptCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'UniCalSync.gs';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePushWebhook = async () => {
    setStatusBanner(null);
    setPushing(true);
    try {
      const res = await pushViaAppsScriptWebhook({
        webhookUrl,
        webhookSecret,
        plan,
        settings,
        replaceExisting,
      });
      setStatusBanner({
        type: 'ok',
        text: `Đồng bộ 1 chạm thành công ${res.createdCount}/${res.totalAttempted} chuỗi sự kiện vào lịch “${res.calendarSummary}”${
          res.deletedCount > 0 ? ` (đã dọn ${res.deletedCount} sự kiện cũ của kỳ này)` : ''
        }!`,
        calendarUrl: res.calendarUrl,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err.message,
      });
    } finally {
      setPushing(false);
    }
  };

  const handleDownloadICS = () => {
    const icsText = generateICS(plan, settings);
    const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (settings.semesterName || 'lich-hoc')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    a.download = `unical-${slug || 'lich-hoc'}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusBanner({
      type: 'ok',
      text: `Đã tải file .ics chuẩn RFC 5545 (${plannedEvents.length} chuỗi sự kiện). Bấm nút "2. Mở trang Nhập lịch Google Calendar" bên dưới để tải tệp lên ngay!`,
    });
  };

  return (
    <div className="sync-grid">
      {/* Left Column: Zero-Client-ID Sync Methods (above the fold) + Calendar Config */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        {/* Zero-Client-ID Sync Panel */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Đồng bộ lên Google Calendar (Không cần Google Cloud / Client ID)</h2>
              <p className="panel-desc">
                Hoạt động mượt với cả Gmail cá nhân lẫn email trường (<span className="mono">@student.hcmus.edu.vn</span>…),
                không lo lỗi <span className="mono">origin_mismatch</span> hay <span className="mono">access_denied</span>
              </p>
            </div>
            <CalendarCheck size={19} color="#52525b" />
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {/* Method Switcher Cards */}
            <div className="two-col" style={{ gap: '10px' }}>
              <button
                type="button"
                id="sync-method-gas"
                className={`preset-card ${syncMethod === 'gas' ? 'active' : ''}`}
                onClick={() => {
                  setSyncMethod('gas');
                  setStatusBanner(null);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <span className="preset-card-title">Cách 1 · Google Apps Script</span>
                  <span className="pill pill-auto">Đủ 11 màu</span>
                </div>
                <div className="preset-card-sub">
                  Tự tạo lịch học kỳ riêng, giữ đủ 11 màu từng môn, nhắc nhở &amp; chống trùng sự kiện (30 giây)
                </div>
              </button>

              <button
                type="button"
                id="sync-method-ics"
                className={`preset-card ${syncMethod === 'ics' ? 'active' : ''}`}
                onClick={() => {
                  setSyncMethod('ics');
                  setStatusBanner(null);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                  <span className="preset-card-title">Cách 2 · File .ics chuẩn hóa</span>
                  <span className="pill">15 giây</span>
                </div>
                <div className="preset-card-sub">
                  Tải tệp .ics chuẩn RFC 5545 để nhập vào Google Calendar, Apple Calendar (iPhone/Mac) hoặc Outlook
                </div>
              </button>
            </div>

            {statusBanner && (
              <div
                className={`alert ${
                  statusBanner.type === 'ok'
                    ? 'alert-success'
                    : statusBanner.type === 'err'
                    ? 'alert-danger'
                    : 'alert-info'
                }`}
                style={{ flexDirection: 'column', gap: '8px' }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  {statusBanner.type === 'ok' ? (
                    <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
                  ) : (
                    <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
                  )}
                  <div>{statusBanner.text}</div>
                </div>
                {statusBanner.calendarUrl && (
                  <a
                    href={statusBanner.calendarUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary btn-sm"
                    style={{ alignSelf: 'flex-start', textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} />
                    Mở Google Calendar kiểm tra ngay
                  </a>
                )}
              </div>
            )}

            {/* METHOD 1: GOOGLE APPS SCRIPT */}
            {syncMethod === 'gas' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div
                  style={{
                    padding: '14px 16px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '7px' }}>
                    <Terminal size={16} />
                    Chạy ngay trong 30 giây (đã nhúng sẵn {plannedEvents.length} chuỗi sự kiện của bạn)
                  </div>

                  <ol className="steps-list">
                    <li>
                      Bấm nút <strong>Copy mã Script &amp; Mở script.google.com</strong> bên dưới → chọn{' '}
                      <strong>+ Dự án mới (New project)</strong>.
                    </li>
                    <li>
                      Trong khung soạn mã, nhấn <span className="mono">Ctrl + A</span> xóa mã mặc định, nhấn{' '}
                      <span className="mono">Ctrl + V</span> dán mã vừa copy, nhấn <span className="mono">Ctrl + S</span>{' '}
                      để lưu rồi bấm nút <strong>▶ Chạy (Run)</strong>.
                    </li>
                    <li>
                      Lần đầu Google hỏi quyền trên chính tài khoản của bạn: bấm <strong>Xem lại quyền</strong> → chọn
                      Gmail → <em>(nếu hiện cảnh báo ứng dụng cá nhân: bấm <strong>Nâng cao / Advanced</strong> →{' '}
                      <strong>Đi tới Dự án…</strong>)</em> → <strong>Cho phép (Allow)</strong>. Xong!
                    </li>
                  </ol>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '9px' }}>
                    <button
                      type="button"
                      id="btn-copy-open-gas"
                      className="btn btn-accent"
                      disabled={plannedEvents.length === 0}
                      onClick={() => copyScriptToClipboard({ openPortal: true })}
                    >
                      <ExternalLink size={15} />
                      Copy mã Script &amp; Mở script.google.com
                    </button>

                    <button
                      type="button"
                      id="btn-copy-gas"
                      className="btn btn-secondary"
                      disabled={plannedEvents.length === 0}
                      onClick={() => copyScriptToClipboard({ openPortal: false })}
                    >
                      {copiedScript ? <Check size={15} /> : <Copy size={15} />}
                      {copiedScript ? 'Đã copy mã!' : 'Chỉ Copy mã'}
                    </button>

                    <button
                      type="button"
                      id="btn-toggle-gas-code"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setShowScriptCode((v) => !v)}
                    >
                      <Code2 size={14} />
                      {showScriptCode ? 'Ẩn mã Script' : 'Xem mã Script'}
                    </button>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={plannedEvents.length === 0}
                      onClick={handleDownloadScriptFile}
                    >
                      <Download size={14} />
                      Tải .gs
                    </button>
                  </div>

                  {showScriptCode && (
                    <pre
                      className="mono"
                      style={{
                        margin: 0,
                        padding: '11px',
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '11.5px',
                        maxHeight: '260px',
                        overflow: 'auto',
                      }}
                    >
                      {appsScriptCode}
                    </pre>
                  )}
                </div>

                {/* Optional 1-click Webhook Bridge */}
                <div
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                  }}
                >
                  <button
                    type="button"
                    id="btn-toggle-webhook"
                    onClick={() => setShowWebhookBox((v) => !v)}
                    style={{
                      width: '100%',
                      padding: '11px 14px',
                      background: 'var(--bg-surface)',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '13px' }}>
                      <Zap size={15} color="#0f62fe" />
                      Tùy chọn: Gắn link Web App (/exec) để đẩy 1 chạm cho các lần sau
                    </span>
                    {showWebhookBox || webhookUrl ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>

                  {(showWebhookBox || Boolean(webhookUrl)) && (
                    <div
                      style={{
                        padding: '13px 14px',
                        borderTop: '1px solid var(--border)',
                        background: '#faf9f6',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <p className="field-hint" style={{ margin: 0, lineHeight: 1.45 }}>
                        Trong dự án Apps Script vừa dán ở trên, nếu bạn bấm{' '}
                        <strong>Triển khai (Deploy) → Tùy chọn triển khai mới → Ứng dụng web (Web app)</strong>, chọn{' '}
                        <em>Thực thi dưới dạng: Tôi (Me)</em> và <em>Ai có quyền truy cập: Bất kỳ ai (Anyone)</em> rồi dán
                        link <span className="mono">.../exec</span> vào đây, các lần sửa lịch hoặc học kỳ sau bạn chỉ cần
                        bấm 1 nút bên dưới là xong!
                      </p>
                      <div className="field">
                        <label htmlFor="gas-webhook-url">Apps Script Web App URL (kết thúc bằng /exec)</label>
                        <input
                          id="gas-webhook-url"
                          className="input mono"
                          value={webhookUrl}
                          onChange={(e) => handleSaveWebhookUrl(e.target.value)}
                          placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                        />
                      </div>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <button
                          type="button"
                          id="btn-push-webhook"
                          className="btn btn-primary"
                          disabled={pushing || !webhookUrl.trim() || plannedEvents.length === 0}
                          onClick={handlePushWebhook}
                        >
                          <Zap size={15} />
                          {pushing
                            ? 'Đang đồng bộ lên Google Calendar…'
                            : `Đẩy 1 chạm ${plannedEvents.length} chuỗi sự kiện`}
                        </button>
                        <a
                          href="https://calendar.google.com/calendar/r"
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary btn-sm"
                          style={{ textDecoration: 'none' }}
                        >
                          <ExternalLink size={13} />
                          Mở Google Calendar
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* METHOD 2: STRICT RFC 5545 .ICS FILE IMPORT */}
            {syncMethod === 'ics' && (
              <div
                style={{
                  padding: '14px 16px',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <FileSpreadsheet size={16} />
                  Nhập qua tệp .ics chuẩn RFC 5545 (đã sửa lỗi gập dòng 75-byte tiếng Việt &amp; UID)
                </div>

                <ol className="steps-list">
                  <li>
                    Bấm <strong>1. Tải file .ics chuẩn</strong> bên dưới để lưu tệp lịch về máy.
                  </li>
                  <li>
                    <em>(Khuyên dùng)</em> Nếu muốn tách lịch học thành 1 lịch riêng dễ bật/tắt, bấm{' '}
                    <a
                      href="https://calendar.google.com/calendar/u/0/r/settings/createcalendar"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Tạo lịch phụ mới trên Google Calendar
                    </a>{' '}
                    trước.
                  </li>
                  <li>
                    Bấm <strong>2. Mở trang Nhập lịch Google Calendar</strong> → chọn tệp <span className="mono">.ics</span>{' '}
                    vừa tải → chọn lịch đích → bấm <strong>Nhập (Import)</strong>!
                  </li>
                </ol>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  <button
                    type="button"
                    id="btn-download-ics"
                    className="btn btn-accent"
                    onClick={handleDownloadICS}
                    disabled={plannedEvents.length === 0}
                  >
                    <Download size={15} />
                    1. Tải file .ics chuẩn ({plannedEvents.length} chuỗi sự kiện)
                  </button>

                  <a
                    id="btn-open-gcal-import"
                    href="https://calendar.google.com/calendar/u/0/r/settings/export"
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={15} />
                    2. Mở trang Nhập lịch Google Calendar
                  </a>
                </div>

                <p className="field-hint" style={{ margin: 0 }}>
                  Lưu ý: Tính năng Nhập file .ics của Google Calendar sẽ dùng chung 1 màu của lịch đích. Nếu bạn muốn
                  <strong> mỗi môn học hiển thị 1 màu riêng biệt</strong> như bảng bên phải, hãy chọn{' '}
                  <strong>Cách 1 · Google Apps Script</strong>.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Cấu hình lịch đích &amp; Thông báo nhắc</h2>
              <p className="panel-desc">
                Tự phân màu từng môn học, đánh dấu đỏ lịch thi và gắn thông báo nhắc trước giờ
              </p>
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
                  value={settings.syncTarget === 'primary' ? 'primary' : 'dedicated'}
                  onChange={(e) => onChangeSettings({ ...settings, syncTarget: e.target.value })}
                >
                  <option value="dedicated">Tạo lịch riêng cho học kỳ (Khuyên dùng)</option>
                  <option value="primary">Lịch chính (Primary Calendar)</option>
                </select>
              </div>
              {settings.syncTarget !== 'primary' && (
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
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={settings.includeCourseCodeInTitle}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, includeCourseCodeInTitle: e.target.checked })
                  }
                />
                <span>
                  Hiển thị mã học phần ở đầu tiêu đề (VD: <span className="mono">[CSC10003]</span> Phương pháp lập trình…)
                </span>
              </label>
              {syncMethod === 'gas' && (
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                  />
                  <span>
                    Tự động dọn sự kiện UniCal cũ của học kỳ này trước khi tạo mới (chống trùng lịch khi đồng bộ lại)
                  </span>
                </label>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Event Payload Preview + Quick 1-by-1 Template Add */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Xem trước sự kiện sẽ tạo ({plannedEvents.length})</h2>
            <p className="panel-desc">
              Mỗi đoạn tuần liên tục tạo 1 chuỗi lặp (RRULE); có thể bấm <strong>+ Thêm lẻ</strong> để mở nhanh từng môn
              trên Google Calendar
            </p>
          </div>
          <button
            type="button"
            id="btn-toggle-json-preview"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowJsonPreview((v) => !v)}
          >
            <Code2 size={14} />
            {showJsonPreview ? 'Xem danh sách' : 'Xem JSON'}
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
                maxHeight: '560px',
              }}
            >
              {JSON.stringify(
                plannedEvents.map((e) => e.body),
                null,
                2
              )}
            </pre>
          ) : (
            <div style={{ maxHeight: '620px', overflowY: 'auto' }}>
              {plannedEvents.map((ev, idx) => {
                const color = getGCalColor(ev.body.colorId);
                const startDate = ev.body.start.dateTime.slice(0, 10);
                const startTime = ev.body.start.dateTime.slice(11, 16);
                const endTime = ev.body.end.dateTime.slice(11, 16);
                const count = ev.repeatCount || 1;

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
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: '8px',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '13.5px', lineHeight: 1.35 }}>
                          {ev.body.summary}
                        </div>
                        {ev.templateUrl && (
                          <a
                            href={ev.templateUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary btn-sm"
                            style={{
                              padding: '3px 8px',
                              fontSize: '11.5px',
                              textDecoration: 'none',
                              flexShrink: 0,
                            }}
                            title="Mở trang tạo nhanh sự kiện này trên Google Calendar (đã điền sẵn giờ & lặp tuần)"
                          >
                            <CalendarPlus size={12} />
                            Thêm lẻ
                          </a>
                        )}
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
                        <span className="pill">Màu: {color.viName}</span>
                        <span className="pill">
                          Nhắc:{' '}
                          {(ev.body.reminders?.overrides || [])
                            .map((r) =>
                              r.minutes >= 1440
                                ? `${r.minutes / 1440} ngày`
                                : r.minutes >= 60
                                ? `${r.minutes / 60} giờ`
                                : `${r.minutes}p`
                            )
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
