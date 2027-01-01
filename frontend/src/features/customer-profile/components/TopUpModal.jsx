import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, QrCode, Copy, Check, AlertCircle } from 'lucide-react';

const PRESET_AMOUNTS = [20000, 50000, 100000, 200000, 500000];
const DEFAULT_TOPUP_AMOUNT = 50000;
const MIN_TOPUP_AMOUNT = 10000;
const MAX_TOPUP_AMOUNT = 5000000;

const VIETQR_BANK_CODE = 'vcb';
const VIETQR_ACCOUNT_NO = '1040682932';
const VIETQR_ACCOUNT_NAME = 'TON HOANG CAM';

function validateTopUpAmount(rawText) {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) {
    return {
      isValid: false,
      amount: 0,
      error: 'Vui lòng nhập số tiền cần nạp (từ 10.000đ đến 5.000.000đ).',
    };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      isValid: false,
      amount: 0,
      error: 'Số tiền nạp chỉ chấp nhận số nguyên dương (VNĐ).',
    };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return {
      isValid: false,
      amount: 0,
      error: 'Số tiền nạp phải lớn hơn 0đ.',
    };
  }
  if (parsed < MIN_TOPUP_AMOUNT) {
    return {
      isValid: false,
      amount: parsed,
      error: `Số tiền nạp tối thiểu là ${MIN_TOPUP_AMOUNT.toLocaleString('vi-VN')}đ.`,
    };
  }
  if (parsed > MAX_TOPUP_AMOUNT) {
    return {
      isValid: false,
      amount: parsed,
      error: `Số tiền nạp tối đa mỗi lần là ${MAX_TOPUP_AMOUNT.toLocaleString('vi-VN')}đ.`,
    };
  }
  return { isValid: true, amount: parsed, error: '' };
}

function buildVietQrUrl(amount, transferContent) {
  const params = new URLSearchParams({
    amount: String(amount),
    addInfo: transferContent,
    accountName: VIETQR_ACCOUNT_NAME,
  });
  return `https://img.vietqr.io/image/${VIETQR_BANK_CODE}-${VIETQR_ACCOUNT_NO}-compact2.png?${params.toString()}`;
}

function VietQrPreviewBox({
  isValidAmount,
  validationError,
  qrUrl,
  qrLoading,
  qrError,
  onLoad,
  onError,
}) {
  if (!isValidAmount) {
    return (
      <div className="text-center p-4 space-y-1.5">
        <AlertCircle className="w-7 h-7 text-amber-500 mx-auto" />
        <p className="text-xs font-bold text-slate-700">Chưa thể tạo mã QR</p>
        <p className="text-[11px] text-rose-600 font-medium leading-snug">{validationError}</p>
      </div>
    );
  }

  if (qrError) {
    return (
      <div className="text-center p-3">
        <AlertCircle className="w-6 h-6 text-rose-400 mx-auto mb-1" />
        <span className="text-[11px] text-slate-500 font-medium block leading-tight">
          Mạng chậm, vui lòng chuyển khoản thủ công theo thông tin bên dưới
        </span>
      </div>
    );
  }

  return (
    <>
      {qrLoading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center space-y-1.5 bg-white rounded-xl">
          <div className="w-7 h-7 border-3 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-[10px] text-slate-400 font-medium tabular-nums">
            Đang tạo QR...
          </span>
        </div>
      )}
      <img
        src={qrUrl}
        alt="Mã VietQR Thanh Toán"
        className={`w-full h-full object-contain rounded-lg ${
          qrLoading ? 'opacity-0' : 'opacity-100 transition-opacity duration-300'
        }`}
        onLoad={onLoad}
        onError={onError}
      />
    </>
  );
}

// TopUpModal Component --> Modal nạp tiền tự động qua mã VietQR động cho khách hàng
export default function TopUpModal({ isOpen, onClose, memberId }) {
  const [amountInput, setAmountInput] = useState(String(DEFAULT_TOPUP_AMOUNT));
  const [qrAmount, setQrAmount] = useState(DEFAULT_TOPUP_AMOUNT);
  const [copied, setCopied] = useState(false);
  const [qrLoading, setQrLoading] = useState(true);
  const [qrError, setQrError] = useState(false);
  const copyTimerRef = useRef(null);

  const amountValidation = validateTopUpAmount(amountInput);

  // Reset về mặc định mỗi lần mở lại modal
  useEffect(() => {
    if (!isOpen) return undefined;
    setAmountInput(String(DEFAULT_TOPUP_AMOUNT));
    setQrAmount(DEFAULT_TOPUP_AMOUNT);
    setCopied(false);
    setQrError(false);
    return undefined;
  }, [isOpen]);

  // Debounce 350ms khi tự gõ số tiền để không spam request tạo ảnh VietQR
  useEffect(() => {
    if (!isOpen || !amountValidation.isValid || amountValidation.amount === qrAmount) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setQrAmount(amountValidation.amount);
    }, 350);
    return () => clearTimeout(timer);
  }, [isOpen, amountValidation.isValid, amountValidation.amount, qrAmount]);

  // Reset trạng thái tải ảnh mỗi khi mã QR thay đổi
  useEffect(() => {
    if (!isOpen) return;
    setQrLoading(true);
    setQrError(false);
  }, [isOpen, qrAmount, memberId]);

  // Dọn timer copy khi đóng/hủy component
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const transferContent = `NEXUS ${memberId || ''}`.trim();
  const qrUrl = buildVietQrUrl(qrAmount, transferContent);

  const handleSelectPreset = (amt) => {
    setAmountInput(String(amt));
    setQrAmount(amt);
  };

  const handleCustomAmountChange = (e) => {
    // Chỉ giữ chữ số 0-9: chặn dấu âm, dấu thập phân, chữ cái ngay khi nhập
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 8);
    setAmountInput(digitsOnly);
  };

  const handleCopyContent = () => {
    if (navigator?.clipboard?.writeText) {
      void navigator.clipboard.writeText(transferContent);
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-150">
        {/* 1. Header của modal */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-600 flex items-center justify-center font-bold">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 leading-tight">
                Nạp Tiền Vào Ví Chính
              </h3>
              <p className="text-[11px] text-slate-500 font-medium">
                Tự động cộng tiền qua VietQR 24/7
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại nạp tiền"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Thân modal */}
        <div className="py-3 space-y-3">
          {/* 2.1: Chọn mệnh giá gợi ý + Tự nhập số tiền */}
          <div className="space-y-2">
            <span className="block text-[11px] font-bold text-slate-700">Chọn nhanh mệnh giá:</span>
            <div className="grid grid-cols-5 gap-1.5">
              {PRESET_AMOUNTS.map((amt) => {
                const isActive = amountValidation.isValid && amountValidation.amount === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleSelectPreset(amt)}
                    className={`py-1.5 px-1 rounded-xl text-xs tabular-nums font-bold transition-all cursor-pointer border ${
                      isActive
                        ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs scale-[1.02]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {(amt / 1000).toLocaleString('vi-VN')}k
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="customer-topup-custom-amount"
                className="block text-[11px] font-bold text-slate-700 mb-1"
              >
                Hoặc tự nhập số tiền (10.000đ – 5.000.000đ):
              </label>
              <div className="relative">
                <input
                  id="customer-topup-custom-amount"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={amountInput}
                  onChange={handleCustomAmountChange}
                  placeholder="Ví dụ: 75000"
                  className={`w-full pl-3 pr-14 py-2 rounded-xl text-sm tabular-nums font-extrabold border focus:outline-none focus:ring-2 transition ${
                    amountValidation.isValid
                      ? 'bg-slate-50 border-slate-200 text-slate-900 focus:bg-white focus:border-cyan-500 focus:ring-cyan-500/20'
                      : 'bg-rose-50/60 border-rose-300 text-rose-800 focus:border-rose-500 focus:ring-rose-500/20'
                  }`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums font-bold text-slate-400 pointer-events-none">
                  VNĐ
                </span>
              </div>
              {!amountValidation.isValid && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{amountValidation.error}</span>
                </p>
              )}
            </div>
          </div>

          {/* 2.2: Khung hiển thị mã QR */}
          <div className="flex flex-col items-center justify-center bg-slate-50 p-3 rounded-2xl border border-slate-200/80">
            <div className="bg-white p-2 rounded-xl shadow-xs border border-slate-200/60 mb-2 relative w-[230px] h-[230px] flex items-center justify-center">
              <VietQrPreviewBox
                isValidAmount={amountValidation.isValid}
                validationError={amountValidation.error}
                qrUrl={qrUrl}
                qrLoading={qrLoading}
                qrError={qrError}
                onLoad={() => setQrLoading(false)}
                onError={() => {
                  setQrLoading(false);
                  setQrError(true);
                }}
              />
            </div>

            <div className="flex flex-col items-center gap-0.5 text-center">
              <span className="text-xs font-black text-slate-900 tracking-tight uppercase">
                NEXUS CYBER - {VIETQR_ACCOUNT_NAME}
              </span>
              <span className="text-[11px] tabular-nums text-slate-600 font-medium">
                Vietcombank (VCB) - STK:{' '}
                <strong className="text-slate-900 font-bold">{VIETQR_ACCOUNT_NO}</strong>
              </span>
            </div>
          </div>

          {/* 2.3: Số tiền, Nội dung CK + nút Copy & Lưu ý không sửa nội dung */}
          <div className="bg-amber-50/90 border border-amber-200/90 p-3 rounded-2xl flex flex-col gap-2">
            <div className="flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[11px] text-amber-900 font-semibold leading-tight">
                <strong>Không chỉnh sửa nội dung chuyển khoản</strong> bên dưới để hệ thống SePay tự
                động cộng đúng tiền vào Ví chính của bạn.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div className="bg-white px-2.5 py-1.5 rounded-xl border border-amber-200 shadow-2xs flex flex-col justify-center">
                <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                  Số tiền nạp
                </span>
                <span className="text-xs tabular-nums font-black text-slate-900">
                  {amountValidation.isValid
                    ? `${amountValidation.amount.toLocaleString('vi-VN')} đ`
                    : '—'}
                </span>
              </div>

              <div className="bg-white px-2.5 py-1.5 rounded-xl border border-amber-200 shadow-2xs flex items-center justify-between">
                <div className="flex flex-col min-w-0">
                  <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                    Nội dung CK
                  </span>
                  <span className="text-xs tabular-nums font-black text-amber-900 truncate">
                    {transferContent}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Sao chép nội dung chuyển khoản"
                  onClick={handleCopyContent}
                  className="p-1 rounded-lg text-cyan-600 hover:bg-cyan-50 transition cursor-pointer shrink-0 ml-1"
                  title="Sao chép nội dung"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold rounded-2xl text-xs shadow-md shadow-cyan-600/20 transition-all cursor-pointer"
          >
            Đã chuyển khoản xong
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
