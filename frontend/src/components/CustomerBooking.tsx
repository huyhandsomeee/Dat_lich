import React, { useMemo } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  QrCode,
  ShieldCheck,
  Store,
} from 'lucide-react';
import {
  BookingConfirmation,
  FALLBACK_SERVICES,
  Service,
  Shop,
  STANDARD_SLOTS,
  formatFullDate,
  formatShortDate,
  getQuickDates,
  money,
  today,
} from '../types';

type Props = {
  shop: Shop;
  services: Service[];
  serviceId: string;
  onSelectService: (id: string) => void;
  date: string;
  onSelectDate: (iso: string) => void;
  slots: string[];
  slotsLoaded: boolean;
  time: string;
  onSelectTime: (t: string) => void;
  name: string;
  onChangeName: (v: string) => void;
  phone: string;
  onChangePhone: (v: string) => void;
  note: string;
  onChangeNote: (v: string) => void;
  payOnline: boolean;
  onChangePayOnline: (v: boolean) => void;
  loading: boolean;
  error: string;
  confirmed: BookingConfirmation | null;
  onResetConfirmed: () => void;
  onSubmit: (e?: React.FormEvent) => void;
  onOpenShopInfo: () => void;
};

export function CustomerBooking(props: Props) {
  const {
    shop,
    services,
    serviceId,
    onSelectService,
    date,
    onSelectDate,
    slots,
    slotsLoaded,
    time,
    onSelectTime,
    name,
    onChangeName,
    phone,
    onChangePhone,
    note,
    onChangeNote,
    payOnline,
    onChangePayOnline,
    loading,
    error,
    confirmed,
    onResetConfirmed,
    onSubmit,
    onOpenShopInfo,
  } = props;

  const displayServices = services.length ? services : FALLBACK_SERVICES;
  const selectedService = displayServices.find((s) => s.id === serviceId) || displayServices[0];
  const quickDates = useMemo(() => getQuickDates(), []);
  const minDate = today();

  const allDisplaySlots = useMemo(() => {
    const merged = new Set<string>([...STANDARD_SLOTS, ...slots]);
    return Array.from(merged).sort();
  }, [slots]);

  const availableSet = useMemo(() => new Set(slots), [slots]);
  const cleanPhonePreview = phone.replace(/\s+/g, '') || '0912345678';
  const timePreview = (time || '14:30').replace(':', '');

  const renderConfirmation = () => {
    if (!confirmed) return null;
    const appt = confirmed.appointment;
    const apptDate = appt.date.slice(0, 10);
    return (
      <div className="booking-success-card" role="status" aria-live="polite">
        <div className="booking-success-head">
          <CheckCircle2 size={20} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <strong style={{ display: 'block', fontSize: 15 }}>Đặt lịch thành công!</strong>
            <span style={{ fontSize: 13 }}>
              Mã lịch <b className="font-mono">{appt.code}</b> •{' '}
              {appt.service.name} ({appt.durationMin} phút) lúc{' '}
              <b className="font-mono">{appt.startTime}</b> ({formatFullDate(apptDate)})
            </span>
            <span style={{ fontSize: 12 }}>
              Khách hàng: <b>{appt.customerName}</b> • <span className="font-mono">{appt.phone}</span>
            </span>
            {appt.note ? (
              <span style={{ fontSize: 12 }}>
                Ghi chú: <i>{appt.note}</i>
              </span>
            ) : null}
          </div>
        </div>

        {confirmed.payment ? (
          <div
            style={{
              background: '#ffffff',
              borderRadius: 6,
              padding: 12,
              border: '1px solid #E4E4E7',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              color: '#111111',
            }}
          >
            {confirmed.payment.qrUrl && (
              <img
                src={confirmed.payment.qrUrl}
                alt="Mã QR thanh toán SePay"
                className="booking-qr-img"
              />
            )}
            <strong style={{ fontSize: 13, textAlign: 'center' }}>
              {confirmed.payment.configured
                ? 'Quét mã VietQR để thanh toán giữ chỗ'
                : 'Đã ghi nhận yêu cầu thanh toán trước'}
            </strong>
            <span style={{ fontSize: 12, color: '#52525B', textAlign: 'center' }}>
              Số tiền: <b className="font-mono">{money(confirmed.payment.amount)}</b> • Nội dung:{' '}
              <b className="font-mono">{confirmed.payment.reference}</b>
            </span>
          </div>
        ) : (
          <span style={{ fontSize: 13 }}>
            Bạn đã chọn thanh toán sau khi cắt tại quầy (<b className="font-mono">{money(appt.price)}</b>).
          </span>
        )}

        <button type="button" className="btn-secondary" onClick={onResetConfirmed}>
          Đặt thêm lịch khác
        </button>
      </div>
    );
  };

  return (
    <>
      <main className="booking-main">
        {/* Left 8 Columns: 3-Step Booking Flow */}
        <form id="booking-form" className="booking-steps" onSubmit={onSubmit}>
          {confirmed && <div className="mobile-only-confirm">{renderConfirmation()}</div>}

          {/* Step 1: Service Selection */}
          <section className="step-section">
            <div className="step-header">
              <h1 className="step-title">1. Chọn dịch vụ cắt tóc</h1>
              <span className="step-subtitle">
                {displayServices.length} gói dịch vụ • Giá niêm yết, không phát sinh phụ phí
              </span>
            </div>

            <div className="service-grid">
              {displayServices.map((svc, idx) => {
                const isSelected = selectedService?.id === svc.id;
                const isPopular = idx === 1 || svc.name.toLowerCase().includes('combo');
                return (
                  <div
                    key={svc.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    className={`service-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => onSelectService(svc.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectService(svc.id);
                      }
                    }}
                  >
                    <div className="service-card-title-wrap">
                      <h2 className="service-card-name">{svc.name}</h2>
                      {isPopular && <span className="badge-popular">Phổ biến</span>}
                    </div>
                    <span className="service-card-price">{money(svc.price)}</span>
                    <p className="service-card-desc">
                      <span className="font-mono">{svc.durationMin} phút</span> • {svc.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Step 2: Date & Time Slots */}
          <section className="step-section">
            <h2 className="step-title">2. Chọn ngày &amp; khung giờ hợp lý</h2>

            <div className="surface-card">
              <div className="date-row">
                {quickDates.map((item) => {
                  const active = date === item.iso;
                  return (
                    <button
                      key={item.iso}
                      type="button"
                      className={`date-btn ${active ? 'selected' : ''}`}
                      onClick={() => onSelectDate(item.iso)}
                    >
                      <span className="date-btn-label">{item.label}</span>
                      <span className="date-btn-short">{item.short}</span>
                    </button>
                  );
                })}
                <div className="date-custom-wrap">
                  <input
                    type="date"
                    aria-label="Chọn ngày khác"
                    min={minDate}
                    value={date}
                    onChange={(e) => onSelectDate(e.target.value)}
                    className="date-custom-input"
                  />
                </div>
              </div>

              {slotsLoaded && slots.length === 0 ? (
                <div className="slots-empty">
                  Ngày {formatShortDate(date)} hiện đã kín lịch. Bạn vui lòng chọn ngày khác nhé.
                </div>
              ) : (
                <div className="slots-grid" role="group" aria-label="Khung giờ cắt tóc">
                  {allDisplaySlots.map((slot) => {
                    const isAvailable = slotsLoaded && availableSet.has(slot);
                    const isSelected = time === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={!isAvailable}
                        aria-pressed={isSelected}
                        className={`slot-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => onSelectTime(slot)}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Step 3: Contact & Payment Method */}
          <section className="step-section">
            <h2 className="step-title">3. Thông tin liên hệ &amp; Thanh toán</h2>

            <div className="surface-card">
              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="customer-name" className="field-label">
                    Họ và tên
                  </label>
                  <input
                    id="customer-name"
                    type="text"
                    className="field-input"
                    placeholder="Nguyễn Minh Tuấn"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => onChangeName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="customer-phone" className="field-label">
                    Số điện thoại
                  </label>
                  <input
                    id="customer-phone"
                    type="tel"
                    className="field-input font-mono"
                    placeholder="0912 345 678"
                    autoComplete="tel"
                    maxLength={20}
                    value={phone}
                    onChange={(e) => onChangePhone(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="customer-note" className="field-label">
                  Ghi chú kiểu tóc <span className="field-optional">(không bắt buộc)</span>
                </label>
                <input
                  id="customer-note"
                  maxLength={500}
                  type="text"
                  className="field-input"
                  placeholder="Ví dụ: Cắt fade gọn 2 bên, giữ phần mái..."
                  value={note}
                  onChange={(e) => onChangeNote(e.target.value)}
                />
              </div>

              <div className="pay-methods-grid">
                <button
                  type="button"
                  aria-pressed={payOnline}
                  className={`pay-card ${payOnline ? 'selected' : ''}`}
                  onClick={() => onChangePayOnline(true)}
                >
                  <QrCode size={22} className="pay-card-icon" />
                  <div className="pay-card-body">
                    <span className="pay-card-title">Thanh toán trước (VietQR)</span>
                    <span className="pay-card-desc">
                      Chuyển khoản giữ chỗ ưu tiên, đến tiệm là cắt ngay không cần chờ.
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  aria-pressed={!payOnline}
                  className={`pay-card ${!payOnline ? 'selected' : ''}`}
                  onClick={() => onChangePayOnline(false)}
                >
                  <Store size={22} className="pay-card-icon" />
                  <div className="pay-card-body">
                    <span className="pay-card-title">Thanh toán sau khi cắt</span>
                    <span className="pay-card-desc">
                      Thanh toán tiền mặt hoặc quét QR tại quầy sau khi hài lòng với kiểu tóc.
                    </span>
                  </div>
                </button>
              </div>

              {payOnline && (
                <div className="vietqr-preview-box">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span className="vietqr-preview-title">
                      {shop.onlinePaymentConfigured === false
                        ? 'Thanh toán VietQR trực tuyến chưa bật'
                        : 'Chuyển khoản trước qua VietQR / SePay'}
                    </span>
                    <span className="vietqr-preview-sub">
                      {shop.onlinePaymentConfigured === false
                        ? 'Máy chủ chưa cấu hình tài khoản nhận SePay/VietQR. Vui lòng chọn "Thanh toán sau khi cắt" để đặt lịch ngay.'
                        : 'Mã QR và mã đối soát sẽ hiện ngay sau khi bạn bấm xác nhận đặt lịch.'}
                    </span>
                  </div>
                  <span className="vietqr-ref-pill">
                    ND: {cleanPhonePreview} {timePreview}
                  </span>
                </div>
              )}

              {error && (
                <div className="form-error-box" role="alert">
                  {error}
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  color: '#52525B',
                }}
              >
                <ShieldCheck size={15} />
                <span>Thông tin của bạn chỉ dùng để xác nhận lịch hẹn tại tiệm.</span>
              </div>
            </div>
          </section>
        </form>

        {/* Right 4 Columns: Sticky Summary & Shop Info (Desktop) */}
        <aside className="booking-aside booking-aside-desktop-only">
          <div className="surface-card">
            <h3 className="summary-title">Tóm tắt lịch hẹn</h3>

            <div className="summary-rows">
              <div className="summary-row">
                <span className="summary-row-label">Dịch vụ</span>
                <span className="summary-row-val">{selectedService?.name || '—'}</span>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Thời gian</span>
                <span className="summary-row-val font-mono">
                  {formatShortDate(date)} • {time || 'Chưa chọn giờ'}
                </span>
              </div>
              {name.trim() && (
                <div className="summary-row">
                  <span className="summary-row-label">Khách hàng</span>
                  <span className="summary-row-val">
                    {name.trim()}
                    {phone.trim() ? ` • ${phone.trim()}` : ''}
                  </span>
                </div>
              )}
              {note.trim() && (
                <div className="summary-row">
                  <span className="summary-row-label">Ghi chú</span>
                  <span className="summary-row-val" style={{ maxWidth: 190, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {note.trim()}
                  </span>
                </div>
              )}
              <div className="summary-row">
                <span className="summary-row-label">Thanh toán</span>
                <span className={`summary-row-val ${payOnline ? 'accent' : ''}`}>
                  {payOnline ? 'Trả trước (VietQR)' : 'Trả sau tại quầy'}
                </span>
              </div>
            </div>

            <div className="summary-total-row">
              <span className="summary-total-label">Tổng cộng</span>
              <span className="summary-total-price font-mono">
                {money(selectedService?.price || 0)}
              </span>
            </div>

            <button
              type="submit"
              form="booking-form"
              className="btn-primary btn-sheen"
              disabled={loading || !slotsLoaded || !time || !services.some(s => s.id === serviceId)}
            >
              <span>{loading ? 'Đang giữ chỗ...' : 'Xác nhận đặt lịch'}</span>
              {!loading && <ArrowRight size={17} />}
            </button>

            {renderConfirmation()}
          </div>

          <div className="shop-mini-card">
            <img
              src="/images/barbershop_interior.jpg"
              alt={`Không gian ${shop.name}`}
              className="shop-mini-img"
            />
            <div className="shop-mini-body">
              <h3 className="shop-mini-title">Thông tin {shop.name}</h3>
              <p className="shop-mini-desc">
                Tiệm cắt tóc nam phong cách Đẹp - Ngầu - Chất. Không gian sạch sẽ, dụng cụ khử khuẩn chuẩn y tế.
              </p>
              <div className="shop-mini-meta">
                <div className="shop-meta-line">
                  <MapPin size={16} />
                  <span>{shop.address}</span>
                </div>
                <div className="shop-meta-line">
                  <Clock size={16} />
                  <span className="tabular-nums">{shop.hours}</span>
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%', marginTop: 4 }}
                onClick={onOpenShopInfo}
              >
                Xem thông tin &amp; Bảng giá quán
              </button>
            </div>
          </div>
        </aside>
      </main>

      {/* Sticky Bottom Bar for Mobile (< 768px) */}
      <footer className="mobile-sticky-bar">
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span className="font-mono" style={{ fontSize: 12, color: '#52525B' }}>
            {formatShortDate(date)} • {time || 'Chọn giờ'}
          </span>
          <span className="font-mono" style={{ fontSize: 18, fontWeight: 700, color: '#111111' }}>
            {money(selectedService?.price || 0)}
          </span>
        </div>
        <button
          type="submit"
          form="booking-form"
          className="btn-primary"
          disabled={loading || !slotsLoaded || !time || !services.some(s => s.id === serviceId)}
        >
          {loading ? 'Đang đặt...' : 'Đặt lịch ngay'}
        </button>
      </footer>
    </>
  );
}
