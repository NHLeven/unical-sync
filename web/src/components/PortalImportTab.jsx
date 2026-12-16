import React, { useState, useEffect, useRef } from 'react';
import {
  Bookmark,
  Copy,
  Check,
  Upload,
  Sparkles,
  Puzzle,
  ClipboardPaste,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { buildPortalBookmarklet } from '../core/bookmarklet.js';
import { DEMO_PORTAL_DATA, parsePortalInput } from '../core/parser.js';

export default function PortalImportTab({ onImportResult }) {
  const [pasteText, setPasteText] = useState('');
  const [mergeMode, setMergeMode] = useState(false);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const bookmarkletAnchorRef = useRef(null);
  const fileInputRef = useRef(null);

  const currentAppUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'http://localhost:5173/';

  const bookmarkletCode = buildPortalBookmarklet(currentAppUrl);

  // Set javascript: href imperatively to avoid React javascript-URL console warnings
  useEffect(() => {
    if (bookmarkletAnchorRef.current) {
      bookmarkletAnchorRef.current.setAttribute('href', bookmarkletCode);
    }
  }, [bookmarkletCode]);

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletCode);
      setCopiedBookmarklet(true);
      setTimeout(() => setCopiedBookmarklet(false), 2500);
    } catch {
      setFeedback({ type: 'warn', text: 'Không thể truy cập Clipboard — hãy kéo trực tiếp nút Bookmarklet lên thanh dấu trang.' });
    }
  };

  const runParse = (raw, label = 'dữ liệu dán') => {
    const parsed = parsePortalInput(raw);
    if (parsed.courses.length === 0 && parsed.exams.length === 0) {
      setFeedback({
        type: 'err',
        text: parsed.warnings?.[0] || `Không tìm thấy môn học hoặc lịch thi hợp lệ từ ${label}.`,
      });
      return;
    }
    onImportResult(parsed, { merge: mergeMode });
    setFeedback({
      type: 'ok',
      text: `Đã nhập thành công ${parsed.courses.length} buổi học và ${parsed.exams.length} lịch thi từ ${label}.`,
    });
  };

  const handleFiles = async (fileList) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setPasteText(text.slice(0, 12000));
      runParse(text, `tệp "${file.name}"`);
    } catch (err) {
      setFeedback({ type: 'err', text: `Không đọc được tệp: ${err.message}` });
    }
  };

  const loadDemo = () => {
    onImportResult(
      {
        courses: DEMO_PORTAL_DATA.courses,
        exams: DEMO_PORTAL_DATA.exams,
        source: 'demo',
      },
      { merge: false }
    );
    setFeedback({
      type: 'ok',
      text: `Đã nạp bộ lịch mẫu đại học Việt Nam (${DEMO_PORTAL_DATA.courses.length} buổi học + ${DEMO_PORTAL_DATA.exams.length} lịch thi).`,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {feedback && (
        <div className={`alert ${feedback.type === 'ok' ? 'alert-success' : feedback.type === 'warn' ? 'alert-warning' : 'alert-danger'}`}>
          {feedback.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <div>{feedback.text}</div>
        </div>
      )}

      <div className="two-col">
        {/* Left: Direct Browser Extraction (Bookmarklet + Chrome Extension) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Cách 1 · Bookmarklet 1 chạm trên Portal</h2>
                <p className="panel-desc">
                  Đọc trực tiếp trang portal khi bạn đang đăng nhập — không cần cài Extension, không chia sẻ mật khẩu
                </p>
              </div>
              <Bookmark size={18} color="#52525b" />
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="bookmarklet-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <a
                    ref={bookmarkletAnchorRef}
                    className="bookmarklet-drag"
                    onClick={(e) => {
                      e.preventDefault();
                      setFeedback({
                        type: 'warn',
                        text: 'Hãy KÉO nút "Quét lịch Portal → UniCal" lên thanh dấu trang (Bookmarks Bar), rồi bấm nút đó khi đang mở trang Thời khóa biểu của trường!',
                      });
                    }}
                    title="Kéo nút này lên thanh dấu trang trình duyệt"
                  >
                    <Bookmark size={15} />
                    Quét lịch Portal → UniCal
                  </a>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyBookmarklet}>
                    {copiedBookmarklet ? <Check size={14} /> : <Copy size={14} />}
                    {copiedBookmarklet ? 'Đã copy mã' : 'Copy mã Bookmarklet'}
                  </button>
                </div>
                <ol className="steps-list">
                  <li>
                    Hiện thanh dấu trang (<span className="mono">Ctrl + Shift + B</span>) và <strong>kéo nút đen ở trên</strong> thả lên thanh dấu trang.
                  </li>
                  <li>
                    Đăng nhập trang portal của trường (Edusoft, PSC UIS, QLDT, FPT FAP, MyBK, UIT…) và mở mục <strong>Thời khóa biểu</strong> hoặc <strong>Lịch thi</strong>.
                  </li>
                  <li>
                    Bấm vào dấu trang <strong>Quét lịch Portal → UniCal</strong> — dữ liệu sẽ tự trích xuất (kể cả trong iframe) và mở thẳng vào ứng dụng này!
                  </li>
                </ol>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Cách 2 · Chrome Extension (Gom cả Lịch học &amp; Lịch thi)</h2>
                <p className="panel-desc">
                  Hỗ trợ bảng có ô gộp dòng (rowspan), lịch lưới tuần và gom dữ liệu từ nhiều trang portal
                </p>
              </div>
              <Puzzle size={18} color="#52525b" />
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <ol className="steps-list">
                <li>
                  Mở <span className="mono">chrome://extensions</span> (hoặc <span className="mono">edge://extensions</span>) và bật <strong>Developer mode</strong> (Chế độ nhà phát triển).
                </li>
                <li>
                  Chọn <strong>Load unpacked</strong> (Tải tiện ích đã giải nén) và trỏ vào thư mục <span className="mono">unical-sync/extension</span>.
                </li>
                <li>
                  Vào portal trường → mở <strong>Thời khóa biểu</strong> → bấm icon UniCal → <strong>Quét trang này</strong>.
                </li>
                <li>
                  Chuyển sang trang <strong>Lịch thi</strong> → bấm <strong>Quét trang này</strong> lần nữa → bấm <strong>Mở UniCal Web App</strong> để nhận đủ cả lịch học và lịch thi!
                </li>
              </ol>
            </div>
          </div>
        </div>

        {/* Right: Paste Table / Upload HTML-XLS-CSV-JSON */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Cách 3 · Dán bảng hoặc tải tệp từ Portal</h2>
              <p className="panel-desc">
                Hỗ trợ bôi đen copy bảng từ portal (Ctrl+C), file HTML, file .xls xuất từ Edusoft/PSC, CSV hoặc JSON
              </p>
            </div>
            <ClipboardPaste size={18} color="#52525b" />
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div
              className={`dropzone ${dragging ? 'dragging' : ''}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".html,.htm,.xls,.csv,.tsv,.txt,.json"
                style={{ display: 'none' }}
                onChange={(e) => handleFiles(e.target.files)}
              />
              <Upload size={22} color="#52525b" style={{ marginBottom: '6px' }} />
              <div style={{ fontWeight: 700, fontSize: '13.5px' }}>
                Kéo thả hoặc bấm để chọn tệp Portal
              </div>
              <div className="field-hint" style={{ marginTop: '3px' }}>
                Chấp nhận .html (Ctrl+S từ portal), .xls (xuất Excel từ Edusoft/UIS), .csv, .json
              </div>
            </div>

            <div className="field">
              <label htmlFor="portal-paste-area">Hoặc dán trực tiếp bảng lịch học / lịch thi / JSON</label>
              <textarea
                id="portal-paste-area"
                className="textarea"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  'Mã MH\tTên môn học\tSTC\tThứ\tTiết BĐ\tSố tiết\tPhòng\tTuần\nIT003\tCấu trúc dữ liệu\t3\tThứ 2\t1\t3\tB4-302\t123456789012345'
                }
              />
              <span className="field-hint">
                Mẹo: Bôi đen kèm cả dòng tiêu đề cột (Mã MH, Tên môn học, STC, Thứ, Tiết BĐ, Số tiết… hoặc Ngày thi, Giờ thi, Phòng thi).
              </span>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={mergeMode}
                onChange={(e) => setMergeMode(e.target.checked)}
              />
              <span>
                <strong>Gộp thêm</strong> vào danh sách hiện có (hữu ích khi nhập Lịch học trước rồi nhập tiếp Lịch thi)
              </span>
            </label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              <button
                type="button"
                id="btn-parse-paste"
                className="btn btn-primary"
                onClick={() => runParse(pasteText, 'nội dung đã dán')}
                disabled={!pasteText.trim()}
              >
                Phân tích &amp; nhập lịch
              </button>
              <button type="button" className="btn btn-secondary" onClick={loadDemo}>
                <Sparkles size={15} />
                Nạp lịch mẫu ĐH Việt Nam
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
