import { CheckCircle2, Clock, CreditCard, ExternalLink, MapPin, Phone, Scissors, Star } from 'lucide-react';
import { DEFAULT_SHOP, FALLBACK_SERVICES, Service, Shop, money } from '../types';

type Props = {
  shop: Shop;
  services: Service[];
  onBookService: (serviceId?: string) => void;
};

export function ShopInfo({ shop, services, onBookService }: Props) {
  const displayServices = services.length ? services : FALLBACK_SERVICES;
  const minPrice = Math.min(...displayServices.map((s) => s.price));
  const address = shop.address?.trim() || DEFAULT_SHOP.address;
  const mapsSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

  return (
    <>
      <main className="shop-info-main">
        {/* Top Split: Interior Photo + Shop Overview */}
        <section className="shop-hero-grid">
          <div className="shop-hero-photo-wrap">
            <img
              src="/images/barbershop_interior.jpg"
              alt={`Không gian ${shop.name}`}
              className="shop-hero-photo"
            />
          </div>

          <div className="shop-hero-detail">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="shop-hero-badges">
                <span className="open-pill-inline">
                  <span className="status-dot-wrap">
                    <span className="status-pulse" />
                    <span className="status-dot" />
                  </span>
                  Đang mở cửa
                </span>
                <span className="rating-text">
                  <Star size={15} fill="#A1000C" color="#A1000C" />
                  4.9 / 5.0
                </span>
              </div>

              <h1 className="shop-display-title">{shop.name}</h1>

              <p style={{ margin: 0, fontSize: 14, lineHeight: '22px', color: '#52525B' }}>
                Không gian cắt tóc nam hiện đại, chỉn chu từng đường kéo. Đặt lịch trước qua web để chọn khung giờ phù hợp và thanh toán linh hoạt trước hoặc sau khi cắt.
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                paddingTop: 16,
                borderTop: '1px solid #E4E4E7',
              }}
            >
              <div className="shop-meta-line">
                <MapPin size={17} />
                <div className="shop-location-copy">
                  <strong className="shop-location-address">{address}</strong>
                  <a
                    className="shop-map-search-link"
                    href={mapsSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Mở Google Maps để tìm theo địa chỉ quán (mở trong thẻ mới)"
                  >
                    Mở Google Maps
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                  <span className="shop-map-search-hint">Tìm kiếm theo địa chỉ trên Google Maps.</span>
                  <span style={{ fontSize: 12, color: '#52525B' }}>
                    Có chỗ để xe máy &amp; ô tô miễn phí trước cửa
                  </span>
                </div>
              </div>

              <div className="shop-meta-line">
                <Clock size={17} />
                <div>
                  <strong className="tabular-nums" style={{ display: 'block', fontSize: 14 }}>
                    {shop.hours}
                  </strong>
                  <span style={{ fontSize: 12, color: '#52525B' }}>
                    Phục vụ tất cả các ngày (Thứ 2 – Chủ Nhật)
                  </span>
                </div>
              </div>

              <div className="shop-meta-line">
                <Phone size={17} />
                <div>
                  <a
                    href={`tel:${shop.phone.replace(/\s+/g, '')}`}
                    className="font-mono"
                    style={{ display: 'block', fontSize: 14, fontWeight: 600 }}
                  >
                    {shop.phone}
                  </a>
                  <span style={{ fontSize: 12, color: '#52525B' }}>
                    Hotline &amp; Zalo hỗ trợ đặt lịch nhanh
                  </span>
                </div>
              </div>

              <div className="shop-meta-line">
                <CreditCard size={17} />
                <div>
                  <strong style={{ display: 'block', fontSize: 14 }}>Thanh toán linh hoạt</strong>
                  <span style={{ fontSize: 12, color: '#52525B' }}>
                    Chuyển khoản VietQR trước hoặc trả sau tại quầy
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="shop-barber-intro" aria-labelledby="shop-barber-intro-heading">
          <div className="shop-barber-intro-copy">
            <Scissors className="shop-barber-intro-mark" size={28} aria-hidden="true" />
            <h2 id="shop-barber-intro-heading">Người thợ tại {shop.name}</h2>
            <p>
              Một kiểu tóc ưng ý bắt đầu từ việc chia sẻ điều bạn muốn. Hãy trao đổi với thợ
              về kiểu tóc, độ dài và cách chăm sóc phù hợp với sinh hoạt của bạn.
            </p>
          </div>
          <div className="shop-barber-intro-details">
            <dl className="shop-barber-intro-topics">
              <div>
                <dt>Kiểu tóc bạn thích</dt>
                <dd>
                  Mang theo ảnh tham khảo hoặc mô tả phần mái, hai bên và độ dài muốn giữ.
                </dd>
              </div>
              <div>
                <dt>Thói quen chăm sóc tóc</dt>
                <dd>
                  Cho thợ biết bạn thường vuốt sáp, sấy tạo kiểu hay thích tóc gọn, dễ chăm
                  mỗi ngày.
                </dd>
              </div>
            </dl>
            <p className="shop-barber-intro-note">
              Bạn có thể ghi kiểu tóc mong muốn vào phần ghi chú khi đặt lịch để tiện trao
              đổi với thợ.
            </p>
          </div>
        </section>

        {/* Middle Split: Service Price List & Gallery + Commitments */}
        <section className="shop-split-grid">
          <div className="surface-card">
            <div className="price-list-header">
              <h2>Bảng giá dịch vụ</h2>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#52525B' }}>Giá niêm yết</span>
            </div>

            <div className="price-list-items">
              {displayServices.map((svc, idx) => (
                <button
                  key={svc.id}
                  type="button"
                  className="price-list-row"
                  onClick={() => onBookService(svc.id)}
                  title="Chọn dịch vụ này để đặt lịch"
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 16, fontWeight: 600, color: '#111111' }}>
                      {svc.name}
                    </span>
                    <span style={{ fontSize: 12, color: '#52525B' }}>
                      <span className="font-mono">{svc.durationMin} phút</span> • {svc.description}
                    </span>
                  </div>
                  <span
                    className="font-mono"
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: idx === 1 ? '#A1000C' : '#111111',
                      flexShrink: 0,
                    }}
                  >
                    {money(svc.price)}
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn-primary btn-sheen"
              onClick={() => onBookService()}
            >
              Chọn giờ &amp; Đặt lịch ngay
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <h2
                className="font-headline"
                style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 600 }}
              >
                Hình ảnh thực tế
              </h2>
              <div className="gallery-2col">
                <img
                  src="/images/haircut_fade_style.jpg"
                  alt={`Kiểu tóc Fade tại ${shop.name}`}
                  className="gallery-photo"
                />
                <img
                  src="/images/barber_tools_clean.jpg"
                  alt="Dụng cụ cắt tóc khử khuẩn"
                  className="gallery-photo"
                />
              </div>
            </div>

            <div className="surface-card">
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                Cam kết tại {shop.name}
              </h3>
              <div className="commitments-grid">
                <div className="commitment-item">
                  <CheckCircle2 size={18} />
                  <span>Đúng giờ đã đặt lịch</span>
                </div>
                <div className="commitment-item">
                  <CheckCircle2 size={18} />
                  <span>Khử khuẩn dụng cụ 100%</span>
                </div>
                <div className="commitment-item">
                  <CheckCircle2 size={18} />
                  <span>Trả trước QR hoặc sau khi cắt</span>
                </div>
                <div className="commitment-item">
                  <CheckCircle2 size={18} />
                  <span>Miễn phí gửi xe trước tiệm</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Sticky Bottom CTA */}
      <footer className="mobile-sticky-bar">
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: '#52525B' }}>
            Đặt trước giữ chỗ
          </span>
          <span className="font-mono" style={{ fontSize: 16, fontWeight: 700, color: '#111111' }}>
            Từ {money(minPrice)}
          </span>
        </div>
        <button type="button" className="btn-primary" onClick={() => onBookService()}>
          Đặt lịch cắt tóc
        </button>
      </footer>
    </>
  );
}
