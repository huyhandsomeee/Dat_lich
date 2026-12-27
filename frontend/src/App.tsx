import React, { useEffect, useState } from 'react';
import { CalendarDays, Clock, Phone, Store } from 'lucide-react';
import { CustomerBooking } from './components/CustomerBooking';
import { ShopInfo } from './components/ShopInfo';
import { AdminDashboard } from './components/AdminDashboard';
import {
  BookingConfirmation,
  DEFAULT_SHOP,
  FALLBACK_SERVICES,
  Service,
  Shop,
  api,
  today,
} from './types';

type RouteView = 'booking' | 'info' | 'admin';

function resolveRoute(): RouteView {
  if (location.pathname.startsWith('/admin')) return 'admin';
  if (location.pathname.startsWith('/thong-tin')) return 'info';
  return 'booking';
}

export default function App() {
  const [route, setRoute] = useState<RouteView>(resolveRoute);
  const [shop, setShop] = useState<Shop>(DEFAULT_SHOP);
  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState<string>('');
  const [date, setDate] = useState<string>(today());
  const [slots, setSlots] = useState<string[]>([]);
  const [slotsLoaded, setSlotsLoaded] = useState<boolean>(false);
  const [time, setTime] = useState<string>('14:30');
  const [name, setName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [payOnline, setPayOnline] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [confirmed, setConfirmed] = useState<BookingConfirmation | null>(null);

  useEffect(() => {
    const onPop = () => setRoute(resolveRoute());
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const navigate = (next: RouteView) => {
    const path = next === 'admin' ? '/admin' : next === 'info' ? '/thong-tin' : '/';
    if (location.pathname !== path) {
      history.pushState({}, '', path);
    }
    setRoute(next);
    scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    api<Shop>('/public/shop')
      .then((res) => {
        if (!res) return;
        const isStarterTemplate = res.name === 'Tiệm Tóc Mộc';
        setShop(
          isStarterTemplate
            ? DEFAULT_SHOP
            : {
                name: res.name || DEFAULT_SHOP.name,
                address: res.address || DEFAULT_SHOP.address,
                phone: res.phone || DEFAULT_SHOP.phone,
                hours: res.hours || DEFAULT_SHOP.hours,
              }
        );
      })
      .catch(() => {});

    api<Service[]>('/public/services')
      .then((items) => {
        if (items.length) {
          setServices(items);
          setServiceId(items[1]?.id || items[0]?.id || '');
        }
      })
      .catch(() => {
        setServices(FALLBACK_SERVICES);
        setServiceId(FALLBACK_SERVICES[1].id);
      });
  }, []);

  useEffect(() => {
    if (!serviceId || !date) return;
    const isFallback = FALLBACK_SERVICES.some((s) => s.id === serviceId);
    if (isFallback) {
      setSlotsLoaded(false);
      return;
    }
    setSlotsLoaded(false);
    api<{ slots: string[] }>(`/public/slots?date=${date}&serviceId=${serviceId}`)
      .then((data) => {
        setSlots(data.slots);
        setSlotsLoaded(true);
        setTime((prev) => (data.slots.includes(prev) ? prev : data.slots[0] || ''));
      })
      .catch(() => {
        setSlots([]);
        setSlotsLoaded(false);
      });
  }, [serviceId, date]);

  const handleSubmitBooking = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    if (!time) {
      setError('Vui lòng chọn khung giờ cắt tóc.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Vui lòng nhập họ và tên của bạn.');
      document.getElementById('customer-name')?.focus();
      return;
    }
    if (phone.trim().length < 8) {
      setError('Vui lòng nhập số điện thoại hợp lệ.');
      document.getElementById('customer-phone')?.focus();
      return;
    }

    setLoading(true);
    try {
      const result = await api<BookingConfirmation>('/public/bookings', {
        method: 'POST',
        body: JSON.stringify({
          serviceId,
          customerName: name.trim(),
          phone: phone.trim(),
          date,
          startTime: time,
          note: note.trim(),
          payOnline,
        }),
      });
      setConfirmed(result);
      scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa thể đặt lịch. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  if (route === 'admin') {
    return <AdminDashboard shop={shop} onHome={() => navigate('booking')} />;
  }

  return (
    <div className="app-shell">
      {/* Shared Sticky Header (Desktop & Mobile) */}
      <header className="site-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand-group"
            onClick={() => navigate('booking')}
          >
            <img src="/images/logo-1999.jpg" alt={`Logo ${shop.name}`} className="brand-logo" />
            <div className="brand-text">
              <span className="brand-title">{shop.name}</span>
              <span className="brand-sub">
                Đẹp - Ngầu - Chất • {route === 'info' ? 'Thông tin cửa hàng' : 'Đặt lịch trực tuyến'}
              </span>
            </div>
          </button>

          {/* Desktop Navigation Pills */}
          <nav className="header-nav-desktop" aria-label="Điều hướng chính">
            <button
              type="button"
              className={`nav-pill ${route === 'booking' ? 'active' : ''}`}
              onClick={() => navigate('booking')}
            >
              <CalendarDays size={16} />
              <span>Đặt lịch</span>
            </button>
            <button
              type="button"
              className={`nav-pill ${route === 'info' ? 'active' : ''}`}
              onClick={() => navigate('info')}
            >
              <Store size={16} />
              <span>Thông tin quán</span>
            </button>
          </nav>

          {/* Desktop Hours & Hotline */}
          <div className="header-meta-desktop">
            <div className="meta-item">
              <Clock size={17} />
              <span className="tabular-nums">{shop.hours}</span>
            </div>
            <a href={`tel:${shop.phone.replace(/\s+/g, '')}`} className="meta-item phone">
              <Phone size={17} />
              <span>{shop.phone}</span>
            </a>
          </div>

          {/* Mobile Open Pill */}
          <span className="status-badge-open">
            <span className="status-dot" />
            Mở cửa
          </span>
        </div>
      </header>

      {/* Mobile View Switcher Tabs (< 768px) */}
      <nav aria-label="Chuyển mục" className="mobile-tabs-wrap">
        <div className="mobile-tabs">
          <button
            type="button"
            className={`mobile-tab-btn ${route === 'booking' ? 'active' : ''}`}
            onClick={() => navigate('booking')}
          >
            Đặt lịch ngay
          </button>
          <button
            type="button"
            className={`mobile-tab-btn ${route === 'info' ? 'active' : ''}`}
            onClick={() => navigate('info')}
          >
            Thông tin tiệm
          </button>
        </div>
      </nav>

      {/* Active Customer Screen */}
      {route === 'booking' ? (
        <CustomerBooking
          shop={shop}
          services={services}
          serviceId={serviceId}
          onSelectService={setServiceId}
          date={date}
          onSelectDate={setDate}
          slots={slots}
          slotsLoaded={slotsLoaded}
          time={time}
          onSelectTime={setTime}
          name={name}
          onChangeName={setName}
          phone={phone}
          onChangePhone={setPhone}
          note={note}
          onChangeNote={setNote}
          payOnline={payOnline}
          onChangePayOnline={setPayOnline}
          loading={loading}
          error={error}
          confirmed={confirmed}
          onResetConfirmed={() => {
            setConfirmed(null);
            setName('');
            setPhone('');
            setNote('');
          }}
          onSubmit={handleSubmitBooking}
          onOpenShopInfo={() => navigate('info')}
        />
      ) : (
        <ShopInfo
          shop={shop}
          services={services}
          onBookService={(pickedId) => {
            if (pickedId) setServiceId(pickedId);
            navigate('booking');
          }}
        />
      )}

      {/* Footer with Admin Entry */}
      <footer className="site-footer">
        <div className="footer-inner">
          <span>
            <strong style={{ color: '#111111' }}>{shop.name}</strong> • Đẹp - Ngầu - Chất • {shop.address}
          </span>
          <button
            type="button"
            className="footer-admin-btn"
            onClick={() => navigate('admin')}
          >
            Quản trị viên (Admin)
          </button>
        </div>
      </footer>
    </div>
  );
}
