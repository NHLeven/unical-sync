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
  GraduationCap,
  Building2,
} from 'lucide-react';
import { buildPortalBookmarklet } from '../core/bookmarklet.js';
import { DEMO_PORTAL_DATA, HCMUS_SAMPLE_TSV, parsePortalInput } from '../core/parser.js';

export default function PortalImportTab({
  initialPortalMode = 'auto',
  onImportResult,
  onSelectHcmusPreset,
}) {
  const [portalMode, setPortalMode] = useState(initialPortalMode); // 'auto' | 'hcmus'
  const [hcmusCampus, setHcmusCampus] = useState('cs2'); // 'cs2' | 'cs1'
  const [pasteText, setPasteText] = useState('');
  const [mergeMode, setMergeMode] = useState(false);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const bookmarkletAnchorRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (initialPortalMode) setPortalMode(initialPortalMode);
  }, [initialPortalMode]);

  const currentAppUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://nhleven.github.io/unical-sync/';

  const bookmarkletCode = buildPortalBookmarklet(currentAppUrl);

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
      setFeedback({
        type: 'warn',
        text: 'Không thể truy cập Clipboard — hãy kéo trực tiếp nút Bookmarklet lên thanh dấu trang.',
      });
    }
  };

  const runParse = (raw, label = 'dữ liệu dán', forcedMode = portalMode) => {
    const parsed = parsePortalInput(raw, {
      portalMode: forcedMode,
      defaultCampus: hcmusCampus,
    });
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
      text: `Đã nhập thành công ${parsed.courses.length} buổi học và ${parsed.exams.length} lịch thi từ ${label}${
        parsed.portalMeta?.isHcmus
          ? ` (đã áp dụng khung giờ HCMUS ${
              parsed.portalMeta.detectedCampus === 'cs1' ? 'CS1 Nguyễn Văn Cừ' : 'CS2 Linh Trung'
            })`
          : ''
      }.`,
    });
  };

  const handleFiles = async (fileList) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setPasteText(text.slice(0, 14000));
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

  const loadHcmusDemo = () => {
    setPasteText(HCMUS_SAMPLE_TSV);
    runParse(HCMUS_SAMPLE_TSV, 'mẫu Kết quả ĐKHP HCMUS (26-27/HK1)', 'hcmus');
  };

  const handleSwitchMode = (mode) => {
    setPortalMode(mode);
    if (mode === 'hcmus' && onSelectHcmusPreset) {
      onSelectHcmusPreset(hcmusCampus);
    }
  };

  const handleCampusChange = (campus) => {
    setHcmusCampus(campus);
    if (portalMode === 'hcmus' && onSelectHcmusPreset) {
      onSelectHcmusPreset(campus);
    }
  };

  const isHcmus = portalMode === 'hcmus';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Dedicated Portal Mode Selector (General vs HCMUS) */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Chọn chế độ trường / hệ thống Portal</h2>
            <p className="panel-desc">
              Chọn chế độ riêng cho <strong>ĐH Khoa học Tự nhiên (HCMUS)</strong> để đọc chuẩn cột{' '}
              <span className="mono">Lịch Học</span> lẻ tiết (<span className="mono">1-2.5</span>,{' '}
              <span className="mono">3.5-5</span>, <span className="mono">8.5-10</span>), tiền tố{' '}
              <span className="mono">P.cs1/P.cs2</span> và cột <span className="mono">Tuần bắt đầu</span>
            </p>
          </div>
          <GraduationCap size={19} color="#52525b" />
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="two-col" style={{ gap: '12px' }}>
            <button
              type="button"
              id="mode-btn-auto"
              className={`preset-card ${!isHcmus ? 'active' : ''}`}
              onClick={() => handleSwitchMode('auto')}
            >
              <div className="preset-card-title">Đa năng — Mọi trường ĐH Việt Nam</div>
              <div className="preset-card-sub">
                Tự nhận diện Edusoft, PSC UIS, QLDT, FPT FAP, MyBK (HCMUT), HUST, UIT, UEH…
              </div>
            </button>

            <button
              type="button"
              id="mode-btn-hcmus"
              className={`preset-card ${isHcmus ? 'active' : ''}`}
              onClick={() => handleSwitchMode('hcmus')}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span className="preset-card-title">
                  HCMUS — ĐH Khoa học Tự nhiên (ĐHQG-HCM)
                </span>
                <span className="pill pill-lt">Chuyên biệt</span>
              </div>
              <div className="preset-card-sub">
                Đọc chuẩn trang Kết quả ĐKHP (<span className="mono">T2(1-5)-P.cs2:E106</span>, ca TH{' '}
                <span className="mono">2.5</span> tiết, gộp 2 bảng không trùng &amp; ngày Tuần bắt đầu riêng)
              </div>
            </button>
          </div>

          {isHcmus && (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-strong)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <Building2 size={16} color="#18181b" />
                  <strong style={{ fontSize: '13px' }}>Cơ sở mặc định HCMUS:</strong>
                  <div className="segmented">
                    <button
                      type="button"
                      id="btn-hcmus-cs2"
                      className={hcmusCampus === 'cs2' ? 'active' : ''}
                      onClick={() => handleCampusChange('cs2')}
                    >
                      CS2 · Linh Trung (07:30 / Chiều T6 12:40)
                    </button>
                    <button
                      type="button"
                      id="btn-hcmus-cs1"
                      className={hcmusCampus === 'cs1' ? 'active' : ''}
                      onClick={() => handleCampusChange('cs1')}
                    >
                      CS1 · Nguyễn Văn Cừ (07:00 / Chiều T7 12:50)
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  id="btn-load-hcmus-demo"
                  className="btn btn-primary btn-sm"
                  onClick={loadHcmusDemo}
                >
                  <Sparkles size={14} />
                  Nạp mẫu Kết quả ĐKHP HCMUS
                </button>
              </div>

              <div style={{ fontSize: '12.5px', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                • Tự động nhận diện <span className="mono">P.cs1:</span> (Nguyễn Văn Cừ) và{' '}
                <span className="mono">P.cs2:</span> (Linh Trung) cho <strong>từng môn học</strong> ngay cả khi bạn học
                xen kẽ 2 cơ sở trong cùng học kỳ.
                <br />• Quy đổi chính xác 4 ca thực hành 2.5 tiết tại Linh Trung:{' '}
                <span className="mono">1–2.5</span> (<span className="mono">07:30–09:35</span>),{' '}
                <span className="mono">3.5–5</span> (<span className="mono">09:45–11:50</span>),{' '}
                <span className="mono">6–7.5</span> (<span className="mono">12:40–14:45</span>),{' '}
                <span className="mono">8.5–10</span> (<span className="mono">14:55–17:00</span>).
                <br />• Khi quét hoặc nhấn <span className="mono">Ctrl+A → Ctrl+C</span> toàn trang{' '}
                <strong>Kết Quả Đăng Ký Học Phần</strong>, ứng dụng tự bỏ qua môn chưa xếp lịch (như{' '}
                <span className="mono">BAA00030</span>) và gộp thông minh 2 bảng (<em>đã được duyệt</em> +{' '}
                <em>đã đăng ký</em>) để lấy đủ cả <span className="mono">LT</span>, <span className="mono">TH</span> và{' '}
                <span className="mono">Tuần bắt đầu</span> mà không bị nhân đôi môn.
              </div>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`alert ${
            feedback.type === 'ok'
              ? 'alert-success'
              : feedback.type === 'warn'
              ? 'alert-warning'
              : 'alert-danger'
          }`}
        >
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
                <h2 className="panel-title">
                  Cách 1 · Bookmarklet 1 chạm trên {isHcmus ? 'portal.hcmus.edu.vn' : 'Portal'}
                </h2>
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
                        text: 'Hãy KÉO nút "Quét lịch Portal → UniCal" lên thanh dấu trang (Bookmarks Bar), rồi bấm nút đó khi đang mở trang Kết quả ĐKHP / Thời khóa biểu của trường!',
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
                {isHcmus ? (
                  <ol className="steps-list">
                    <li>
                      Hiện thanh dấu trang (<span className="mono">Ctrl + Shift + B</span>) và{' '}
                      <strong>kéo nút đen ở trên</strong> thả lên thanh dấu trang.
                    </li>
                    <li>
                      Đăng nhập <span className="mono">portal.hcmus.edu.vn</span> → vào mục{' '}
                      <strong>Đăng ký học phần → Kết quả ĐKHP</strong> (hoặc <strong>Học tập → Xem lịch thi</strong>).
                    </li>
                    <li>
                      Bấm vào dấu trang <strong>Quét lịch Portal → UniCal</strong> — cả 2 bảng trên trang sẽ tự gộp
                      chuẩn xác và mở thẳng vào ứng dụng!
                    </li>
                  </ol>
                ) : (
                  <ol className="steps-list">
                    <li>
                      Hiện thanh dấu trang (<span className="mono">Ctrl + Shift + B</span>) và{' '}
                      <strong>kéo nút đen ở trên</strong> thả lên thanh dấu trang.
                    </li>
                    <li>
                      Đăng nhập trang portal của trường (HCMUS, Edusoft, PSC UIS, QLDT, FPT FAP, MyBK, UIT…) và mở mục{' '}
                      <strong>Kết quả ĐKHP / Thời khóa biểu</strong> hoặc <strong>Lịch thi</strong>.
                    </li>
                    <li>
                      Bấm vào dấu trang <strong>Quét lịch Portal → UniCal</strong> — dữ liệu sẽ tự trích xuất và mở
                      thẳng vào ứng dụng này!
                    </li>
                  </ol>
                )}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Cách 2 · Chrome Extension (Gom cả Lịch học &amp; Lịch thi)</h2>
                <p className="panel-desc">
                  Quét trang Kết quả ĐKHP rồi chuyển sang Xem lịch thi quét tiếp để gom chung cả hai trong 1 lần
                </p>
              </div>
              <Puzzle size={18} color="#52525b" />
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <ol className="steps-list">
                <li>
                  Mở <span className="mono">chrome://extensions</span> (hoặc <span className="mono">edge://extensions</span>) và bật{' '}
                  <strong>Developer mode</strong>.
                </li>
                <li>
                  Chọn <strong>Load unpacked</strong> và trỏ vào thư mục <span className="mono">unical-sync/extension</span>.
                </li>
                <li>
                  {isHcmus ? (
                    <>
                      Trên <span className="mono">portal.hcmus.edu.vn</span>, mở{' '}
                      <strong>Đăng ký học phần → Kết quả ĐKHP</strong> → bấm icon UniCal →{' '}
                      <strong>Quét trang này</strong>.
                    </>
                  ) : (
                    <>
                      Vào portal trường → mở <strong>Thời khóa biểu / Kết quả ĐKHP</strong> → bấm icon UniCal →{' '}
                      <strong>Quét trang này</strong>.
                    </>
                  )}
                </li>
                <li>
                  Chuyển sang mục <strong>Xem lịch thi</strong> → bấm <strong>Quét trang này</strong> lần nữa → bấm{' '}
                  <strong>Mở UniCal Web App</strong>!
                </li>
              </ol>
            </div>
          </div>
        </div>

        {/* Right: Paste Table / Upload HTML-XLS-CSV-JSON */}
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                Cách 3 · {isHcmus ? 'Dán bảng Kết quả ĐKHP HCMUS hoặc tải tệp HTML' : 'Dán bảng hoặc tải tệp từ Portal'}
              </h2>
              <p className="panel-desc">
                {isHcmus
                  ? 'Chỉ cần bôi đen bảng "Danh sách môn học đã đăng ký" (hoặc Ctrl+A toàn trang Kết quả ĐKHP) rồi Ctrl+C → Ctrl+V vào bên dưới'
                  : 'Hỗ trợ bôi đen copy bảng từ portal (Ctrl+C), file HTML, file .xls xuất từ Edusoft/PSC, CSV hoặc JSON'}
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
                {isHcmus ? 'Kéo thả tệp HTML lưu từ portal.hcmus.edu.vn' : 'Kéo thả hoặc bấm để chọn tệp Portal'}
              </div>
              <div className="field-hint" style={{ marginTop: '3px' }}>
                Chấp nhận .html (Ctrl+S trang Kết quả ĐKHP / Xem lịch thi), .xls, .csv, .json
              </div>
            </div>

            <div className="field">
              <label htmlFor="portal-paste-area">
                {isHcmus
                  ? 'Dán bảng Kết quả ĐKHP hoặc Xem lịch thi từ portal.hcmus.edu.vn'
                  : 'Hoặc dán trực tiếp bảng lịch học / lịch thi / JSON'}
              </label>
              <textarea
                id="portal-paste-area"
                className="textarea"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  isHcmus
                    ? 'Mã MH\tTên Môn Học\tLớp/Nhóm\tLoại ĐK\tLoại\tLịch Học\tTuần bắt đầu\nBAA00102\tKinh tế chính trị Mác - Lênin\t25TTH1\t\tLT\tT2(1-5)-P.cs2:E106\t07/12/2026\nCSC10003\tPhương pháp lập trình hướng đối tượng\t25CTT2A\t\tTH\tT4(1-2.5)-P.cs2:PM_D202\t12/10/2026'
                    : 'Mã MH\tTên môn học\tSTC\tThứ\tTiết BĐ\tSố tiết\tPhòng\tTuần\nIT003\tCấu trúc dữ liệu\t3\tThứ 2\t1\t3\tB4-302\t123456789012345'
                }
              />
              <span className="field-hint">
                {isHcmus
                  ? 'Mẹo HCMUS: Hãy copy bảng "Danh sách môn học đã đăng ký" (bảng dưới) hoặc nhấn Ctrl+A copy cả trang để có đủ cả lớp Thực hành (TH) và cột Tuần bắt đầu!'
                  : 'Mẹo: Bôi đen kèm cả dòng tiêu đề cột (Mã MH, Tên môn học, Lịch Học / Thứ, Tiết BĐ, Số tiết… hoặc Ngày thi, Giờ thi).'}
              </span>
            </div>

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
                checked={mergeMode}
                onChange={(e) => setMergeMode(e.target.checked)}
              />
              <span>
                <strong>Gộp thêm</strong> vào danh sách hiện có (hữu ích khi nhập Kết quả ĐKHP trước rồi nhập tiếp Xem
                lịch thi)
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
                {isHcmus ? 'Phân tích & tạo lịch HCMUS' : 'Phân tích & nhập lịch'}
              </button>
              {isHcmus ? (
                <button type="button" className="btn btn-secondary" onClick={loadHcmusDemo}>
                  <Sparkles size={15} />
                  Nạp mẫu Kết quả ĐKHP HCMUS
                </button>
              ) : (
                <button type="button" className="btn btn-secondary" onClick={loadDemo}>
                  <Sparkles size={15} />
                  Nạp lịch mẫu ĐH Việt Nam
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
