import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  LogOut,
  Plus,
  QrCode,
  Scissors,
  Wallet,
  Banknote,
  X,
} from 'lucide-react';
import {
  ADMIN_TOKEN_KEY,
  AdminStats,
  Appointment,
  Service,
  Shop,
  addDays,
  api,
  formatFullDate,
  money,
  today,
} from '../types';

type Props = {
  shop: Shop;
  onHome: () => void;
};

type PayFilter = 'all' | 'unpaid' | 'paid';
type AdminTab = 'appointments' | 'services';

export function AdminDashboard({ shop, onHome }: Props) {
  const [token, setToken] = useState<string | null>(localStorage.getItem(ADMIN_TOKEN_KEY));
  const [email, setEmail] = useState('admin@tiemtocmoc.vn');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [date, setDate] = useState(today());
  const [search, setSearch] = useState('');
  const [payFilter, setPayFilter] = useState<PayFilter>('all');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [tab, setTab] = useState<AdminTab>('appointments');
  const [toast, setToast] = useState('');
  const [savingId, setSavingId] = useState('');
  const [showAuditModal, setShowAuditModal] = useState(false);

  const load = async () => {
    if (!token) return;
    try {
      const [list, summary] = await Promise.all([
        api<Appointment[]>(
          `/admin/appointments?date=${date}&search=${encodeURIComponent(search)}`
        ),
        api<AdminStats>('/admin/stats'),
      ]);
      setAppointments(list);
      setStats(summary);
    } catch {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      setToken(null);
    }
  };

  useEffect(() => {
    void load();
  }, [token, date, search]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await api<{ token: string }>('/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      setToken(res.token);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    }
  };

  const logout = () => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setToken(null);
  };

  const updateAppt = async (id: string, body: Record<string, unknown>, message: string) => {
    setSavingId(id);
    try {
      await api(`/admin/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setToast(message);
      await load();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Không lưu được.');
    } finally {
      setSavingId('');
      setTimeout(() => setToast(''), 2600);
    }
  };

  // Daily Cashflow Audit derived from live appointments on selected date
  const audit = useMemo(() => {
    const active = appointments.filter((a) => a.status !== 'CANCELLED');
    let totalExpected = 0;
    let qrPaid = 0;
    let qrCount = 0;
    let cashPaid = 0;
    let cashCount = 0;
    let pendingAmount = 0;
    let pendingCount = 0;

    for (const a of active) {
      totalExpected += a.price;
      if (a.paymentStatus === 'PAID') {
        if (a.paymentMethod === 'SEPAY') {
          qrPaid += a.price;
          qrCount += 1;
        } else {
          cashPaid += a.price;
          cashCount += 1;
        }
      } else {
        pendingAmount += a.price;
        pendingCount += 1;
      }
    }

    return {
      totalCount: active.length,
      totalExpected,
      qrPaid,
      qrCount,
      cashPaid,
      cashCount,
      actualCollected: qrPaid + cashPaid,
      pendingAmount,
      pendingCount,
      paidCount: qrCount + cashCount,
    };
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (payFilter === 'unpaid') return a.status !== 'CANCELLED' && a.paymentStatus !== 'PAID';
      if (payFilter === 'paid') return a.paymentStatus === 'PAID';
      return true;
    });
  }, [appointments, payFilter]);

  if (!token) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-left">
          <button
            type="button"
            className="btn-secondary"
            style={{ alignSelf: 'flex-start' }}
            onClick={onHome}
          >
            <ChevronLeft size={16} />
            Về trang đặt lịch
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src="/images/logo-1999.jpg" alt={shop.name} className="brand-logo" />
            <div className="brand-text">
              <span className="brand-title">{shop.name} • Admin</span>
              <span className="brand-sub">Quản lý lịch hẹn &amp; Kiểm kê dòng tiền</span>
            </div>
          </div>

          <div>
            <h1 className="step-title" style={{ marginBottom: 8 }}>
              Đăng nhập quản trị
            </h1>
            <p style={{ margin: 0, color: '#52525B', fontSize: 14 }}>
              Theo dõi lịch cắt tóc theo ngày, phân công thợ và đối soát doanh thu tiền mặt / VietQR.
            </p>
          </div>

          <form onSubmit={login} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field-group">
              <label htmlFor="admin-email" className="field-label">
                Email quản trị
              </label>
              <input
                id="admin-email"
                type="email"
                className="field-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field-group">
              <label htmlFor="admin-password" className="field-label">
                Mật khẩu
              </label>
              <input
                id="admin-password"
                type="password"
                className="field-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {loginError && <div className="form-error-box">{loginError}</div>}

            <button type="submit" className="btn-primary">
              <span>Đăng nhập</span>
              <ArrowRight size={17} />
            </button>
          </form>

          <span className="font-mono" style={{ fontSize: 12, color: '#71717A' }}>
            Tài khoản seed mặc định: admin@tiemtocmoc.vn • DoiMatKhau123!
          </span>
        </div>

        <div className="admin-login-right">
          <img
            src="/images/logo-1999.jpg"
            alt={shop.name}
            style={{ width: 88, height: 88, borderRadius: '9999px', border: '2px solid #A1000C' }}
          />
          <h2>{shop.name}</h2>
          <p style={{ margin: 0, color: '#A1A1AA', maxWidth: 360 }}>
            Đẹp - Ngầu - Chất. Hệ thống quản trị lịch hẹn và kiểm kê dòng tiền trực quan theo thời gian thực.
          </p>
        </div>
      </div>
    );
  }

  const renderPaymentBadge = (a: Appointment) => {
    if (a.status === 'CANCELLED') {
      return <span className="badge-status cancelled">Đã hủy</span>;
    }
    if (a.paymentStatus === 'PAID') {
      return (
        <span className="badge-status paid">
          {a.paymentMethod === 'SEPAY' ? 'Đã trả trước (QR)' : 'Đã thu tiền mặt'}
        </span>
      );
    }
    return <span className="badge-status unpaid">Chờ thu tại quầy</span>;
  };

  return (
    <div className="admin-shell">
      {/* Admin Sticky Header */}
      <header className="admin-header">
        <div className="admin-header-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img
              src="/images/logo-1999.jpg"
              alt={shop.name}
              className="brand-logo"
              style={{ width: 40, height: 40 }}
            />
            <div className="brand-text">
              <span className="brand-title" style={{ fontSize: 20 }}>
                {shop.name} • Admin
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#52525B' }}>
                Quản lý lịch hẹn &amp; Kiểm kê dòng tiền
              </span>
            </div>
          </div>

          <div className="admin-header-actions">
            <button
              type="button"
              className={`nav-pill ${tab === 'appointments' ? 'active' : ''}`}
              onClick={() => setTab('appointments')}
            >
              <Calendar size={16} />
              <span>Lịch &amp; Kiểm kê</span>
            </button>
            <button
              type="button"
              className={`nav-pill ${tab === 'services' ? 'active' : ''}`}
              onClick={() => setTab('services')}
            >
              <Scissors size={16} />
              <span>Dịch vụ</span>
            </button>

            <span
              className="font-mono"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: 6,
                background: '#F4F4F5',
                border: '1px solid #E4E4E7',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              <Calendar size={15} color="#A1000C" />
              {formatFullDate(date)}
            </span>

            <button
              type="button"
              className="btn-dark"
              onClick={() => setShowAuditModal(true)}
            >
              <ClipboardCheck size={17} />
              <span>Chốt sổ kiểm kê ca</span>
            </button>

            <button type="button" className="btn-secondary" onClick={onHome}>
              Trang khách
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={logout}
              title="Đăng xuất"
              aria-label="Đăng xuất"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        {tab === 'appointments' ? (
          <>
            {/* Top 4-Card Revenue & Cashflow Audit Strip */}
            <section aria-label="Kiểm kê doanh thu" className="admin-kpi-grid">
              <article className="kpi-card kpi-card-full-mobile">
                <header className="kpi-card-head">
                  <span className="kpi-label">Tổng doanh thu dự kiến</span>
                  <Wallet size={18} color="#A1000C" />
                </header>
                <p className="kpi-value font-mono">{money(audit.totalExpected)}</p>
                <span className="kpi-sub tabular-nums">
                  {audit.totalCount} đơn đặt lịch ngày {formatFullDate(date)}
                </span>
              </article>

              <article className="kpi-card">
                <header className="kpi-card-head">
                  <span className="kpi-label">Đã thu chuyển khoản (VietQR)</span>
                  <QrCode size={18} color="#15803D" />
                </header>
                <p className="kpi-value success font-mono">{money(audit.qrPaid)}</p>
                <span className="kpi-sub tabular-nums">{audit.qrCount} đơn đã đối soát QR</span>
              </article>

              <article className="kpi-card">
                <header className="kpi-card-head">
                  <span className="kpi-label">Tiền mặt tại két quầy</span>
                  <Banknote size={18} color="#111111" />
                </header>
                <p className="kpi-value font-mono">{money(audit.cashPaid)}</p>
                <span className="kpi-sub tabular-nums">{audit.cashCount} đơn đã thu tại quầy</span>
              </article>

              <article
                className="kpi-card kpi-card-full-mobile"
                style={{
                  background: audit.pendingCount > 0 ? '#FEF3C7' : '#FFFFFF',
                  borderColor: audit.pendingCount > 0 ? '#F59E0B' : '#E4E4E7',
                }}
              >
                <header className="kpi-card-head">
                  <span
                    className="kpi-label"
                    style={{ color: audit.pendingCount > 0 ? '#78350F' : undefined }}
                  >
                    Chờ thu (Trả sau khi cắt)
                  </span>
                  <Clock size={18} color="#B45309" />
                </header>
                <p className="kpi-value warning font-mono">{money(audit.pendingAmount)}</p>
                <span
                  className="kpi-sub tabular-nums"
                  style={{ color: audit.pendingCount > 0 ? '#78350F' : undefined }}
                >
                  {audit.pendingCount} đơn chưa thanh toán
                </span>
              </article>
            </section>

            {/* Filter Bar + Orders Table (Desktop) / Cards (Mobile) */}
            <section className="admin-table-section">
              <div className="admin-toolbar">
                <div className="admin-toolbar-left">
                  <h1 className="admin-toolbar-title">Danh sách lịch &amp; đơn cắt tóc</h1>
                  <div className="filter-pills">
                    <button
                      type="button"
                      className={`filter-pill ${payFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setPayFilter('all')}
                    >
                      Tất cả ({appointments.length})
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${payFilter === 'unpaid' ? 'active' : ''}`}
                      onClick={() => setPayFilter('unpaid')}
                    >
                      Chờ thu tiền ({audit.pendingCount})
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${payFilter === 'paid' ? 'active' : ''}`}
                      onClick={() => setPayFilter('paid')}
                    >
                      Đã thanh toán ({audit.paidCount})
                    </button>
                  </div>
                </div>

                <div className="admin-toolbar-controls">
                  <div className="date-nav">
                    <button
                      type="button"
                      className="date-nav-btn"
                      aria-label="Ngày trước"
                      onClick={() => setDate((d) => addDays(d, -1))}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <input
                      type="date"
                      className="date-nav-input"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                    <button
                      type="button"
                      className="date-nav-btn"
                      aria-label="Ngày sau"
                      onClick={() => setDate((d) => addDays(d, 1))}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  <input
                    type="search"
                    className="search-box"
                    placeholder="Tìm tên, SĐT, mã đơn..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />

                  <span style={{ fontSize: 12, color: '#52525B' }}>
                    Thực thu: <strong className="font-mono" style={{ color: '#111111' }}>{money(audit.actualCollected)}</strong>
                  </span>
                </div>
              </div>

              {/* Desktop Table View */}
              <div className="table-scroll">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Mã đơn</th>
                      <th>Khung giờ</th>
                      <th>Khách hàng</th>
                      <th>Dịch vụ</th>
                      <th>Thợ cắt</th>
                      <th style={{ textAlign: 'right' }}>Số tiền</th>
                      <th>Thanh toán</th>
                      <th>Trạng thái</th>
                      <th style={{ textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAppointments.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <span className="font-mono" style={{ color: '#52525B', fontSize: 13 }}>
                            {a.code}
                          </span>
                        </td>
                        <td>
                          <span
                            className="font-mono"
                            style={{
                              color: a.paymentStatus !== 'PAID' && a.status !== 'CANCELLED' ? '#A1000C' : '#111111',
                              fontWeight: 600,
                            }}
                          >
                            {a.startTime}
                          </span>
                          <span style={{ display: 'block', fontSize: 11, color: '#71717A' }}>
                            {a.durationMin} phút
                          </span>
                        </td>
                        <td>
                          <strong style={{ display: 'block', fontSize: 14 }}>{a.customerName}</strong>
                          <span className="font-mono" style={{ fontSize: 12, color: '#52525B' }}>
                            {a.phone}
                          </span>
                        </td>
                        <td style={{ color: '#52525B' }}>{a.service.name}</td>
                        <td>
                          <select
                            className="select-compact"
                            aria-label={`Phân thợ cho ${a.customerName}`}
                            value={a.staff?.id || ''}
                            onChange={(e) =>
                              updateAppt(
                                a.id,
                                { staffId: e.target.value || null },
                                'Đã cập nhật thợ'
                              )
                            }
                          >
                            <option value="">Chưa phân</option>
                            {(stats?.staff || []).map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="font-mono" style={{ fontWeight: 600 }}>
                            {money(a.price)}
                          </span>
                        </td>
                        <td>{renderPaymentBadge(a)}</td>
                        <td>
                          <select
                            className="select-compact"
                            aria-label={`Trạng thái đơn ${a.code}`}
                            value={a.status}
                            onChange={(e) =>
                              updateAppt(
                                a.id,
                                { status: e.target.value },
                                'Đã cập nhật trạng thái'
                              )
                            }
                          >
                            <option value="CONFIRMED">Đã xác nhận</option>
                            <option value="COMPLETED">Hoàn thành</option>
                            <option value="CANCELLED">Đã hủy</option>
                          </select>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {a.paymentStatus !== 'PAID' && a.status !== 'CANCELLED' ? (
                            <button
                              type="button"
                              className="btn-collect"
                              disabled={savingId === a.id}
                              onClick={() =>
                                updateAppt(
                                  a.id,
                                  { paymentMethod: 'CASH', status: 'COMPLETED' },
                                  'Đã ghi nhận thu tiền mặt'
                                )
                              }
                            >
                              {savingId === a.id ? 'Đang lưu...' : 'Xác nhận đã thu'}
                            </button>
                          ) : (
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: a.status === 'COMPLETED' ? '#15803D' : '#A1000C',
                              }}
                            >
                              {a.status === 'COMPLETED'
                                ? 'Đã xong'
                                : a.status === 'CANCELLED'
                                ? 'Đã hủy'
                                : 'Sắp đến'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {!filteredAppointments.length && (
                  <div style={{ padding: 48, textAlign: 'center', color: '#71717A' }}>
                    <Calendar size={28} style={{ marginBottom: 8 }} />
                    <strong style={{ display: 'block', color: '#111111', marginBottom: 4 }}>
                      Không có lịch hẹn phù hợp
                    </strong>
                    <span>Thử đổi ngày hoặc bỏ bộ lọc tìm kiếm.</span>
                  </div>
                )}
              </div>

              {/* Mobile Card View (< 768px) */}
              <div className="admin-mobile-cards">
                {filteredAppointments.map((a) => (
                  <article key={a.id} className="admin-mobile-card">
                    <header
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className="font-mono"
                            style={{
                              fontWeight: 600,
                              color: a.paymentStatus !== 'PAID' ? '#A1000C' : '#111111',
                            }}
                          >
                            {a.startTime}
                          </span>
                          <strong style={{ fontSize: 15 }}>{a.customerName}</strong>
                        </div>
                        <span style={{ fontSize: 12, color: '#52525B' }}>
                          {a.service.name} • {a.phone}
                        </span>
                      </div>
                      <span className="font-mono" style={{ fontWeight: 600, flexShrink: 0 }}>
                        {money(a.price)}
                      </span>
                    </header>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <select
                        className="select-compact"
                        style={{ flex: 1 }}
                        value={a.staff?.id || ''}
                        onChange={(e) =>
                          updateAppt(
                            a.id,
                            { staffId: e.target.value || null },
                            'Đã cập nhật thợ'
                          )
                        }
                      >
                        <option value="">Thợ: Chưa phân</option>
                        {(stats?.staff || []).map((s) => (
                          <option key={s.id} value={s.id}>
                            Thợ: {s.name}
                          </option>
                        ))}
                      </select>

                      <select
                        className="select-compact"
                        style={{ flex: 1 }}
                        value={a.status}
                        onChange={(e) =>
                          updateAppt(
                            a.id,
                            { status: e.target.value },
                            'Đã cập nhật trạng thái'
                          )
                        }
                      >
                        <option value="CONFIRMED">Đã xác nhận</option>
                        <option value="COMPLETED">Hoàn thành</option>
                        <option value="CANCELLED">Đã hủy</option>
                      </select>
                    </div>

                    <footer
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        paddingTop: 8,
                        borderTop: '1px solid #E4E4E7',
                      }}
                    >
                      {renderPaymentBadge(a)}
                      {a.paymentStatus !== 'PAID' && a.status !== 'CANCELLED' ? (
                        <button
                          type="button"
                          className="btn-collect"
                          disabled={savingId === a.id}
                          onClick={() =>
                            updateAppt(
                              a.id,
                              { paymentMethod: 'CASH', status: 'COMPLETED' },
                              'Đã thu tiền mặt'
                            )
                          }
                        >
                          {savingId === a.id ? '...' : 'Đã thu tiền'}
                        </button>
                      ) : (
                        <span style={{ fontSize: 12, fontWeight: 600, color: '#52525B' }}>
                          {a.status === 'COMPLETED' ? 'Đã xong' : a.code}
                        </span>
                      )}
                    </footer>
                  </article>
                ))}

                {!filteredAppointments.length && (
                  <div style={{ padding: 32, textAlign: 'center', color: '#71717A' }}>
                    Không có lịch hẹn nào cho ngày {formatFullDate(date)}.
                  </div>
                )}
              </div>
            </section>
          </>
        ) : (
          <ServicesAdmin services={stats?.services || []} onChange={load} />
        )}
      </main>

      {/* Shift Audit Summary Modal */}
      {showAuditModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Chốt sổ kiểm kê ca">
          <div className="modal-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 className="font-headline" style={{ margin: 0, fontSize: 22 }}>
                Kiểm kê doanh thu • {formatFullDate(date)}
              </h2>
              <button
                type="button"
                className="btn-secondary"
                style={{ minHeight: 36, padding: '4px 8px' }}
                onClick={() => setShowAuditModal(false)}
                aria-label="Đóng"
              >
                <X size={16} />
              </button>
            </div>

            <div className="summary-rows">
              <div className="summary-row">
                <span className="summary-row-label">Tổng đơn hợp lệ trong ngày</span>
                <span className="summary-row-val font-mono">{audit.totalCount} đơn</span>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Đã thu chuyển khoản (VietQR)</span>
                <span className="summary-row-val font-mono" style={{ color: '#15803D' }}>
                  {money(audit.qrPaid)} ({audit.qrCount} đơn)
                </span>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Tiền mặt tại két quầy</span>
                <span className="summary-row-val font-mono">
                  {money(audit.cashPaid)} ({audit.cashCount} đơn)
                </span>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Chờ thu (Trả sau khi cắt)</span>
                <span className="summary-row-val font-mono" style={{ color: '#B45309' }}>
                  {money(audit.pendingAmount)} ({audit.pendingCount} đơn)
                </span>
              </div>
            </div>

            <div className="summary-total-row">
              <span className="summary-total-label">Tổng thực thu trong ngày</span>
              <span className="summary-total-price font-mono">{money(audit.actualCollected)}</span>
            </div>

            {stats && (
              <div
                style={{
                  background: '#F4F4F5',
                  padding: 12,
                  borderRadius: 6,
                  fontSize: 13,
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ color: '#52525B' }}>Doanh thu tích lũy tháng này</span>
                <strong className="font-mono">{money(stats.monthlyRevenue)}</strong>
              </div>
            )}

            <button
              type="button"
              className="btn-dark"
              style={{ width: '100%' }}
              onClick={() => setShowAuditModal(false)}
            >
              <Check size={16} />
              Đóng bảng kiểm kê
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast-banner" role="status">
          <Check size={16} color="#4ADE80" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

function ServicesAdmin({ services, onChange }: { services: Service[]; onChange: () => Promise<void> }) {
  const [form, setForm] = useState({ name: '', description: '', durationMin: 45, price: 150000 });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api('/admin/services', { method: 'POST', body: JSON.stringify(form) });
      setForm({ name: '', description: '', durationMin: 45, price: 150000 });
      await onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu dịch vụ.');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (s: Service) => {
    await api(`/admin/services/${s.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !s.active }),
    });
    await onChange();
  };

  return (
    <div className="services-admin-grid">
      <section className="admin-table-section">
        <div className="admin-toolbar">
          <div>
            <h2 className="admin-toolbar-title">Bảng dịch vụ tại tiệm</h2>
            <span style={{ fontSize: 12, color: '#52525B' }}>
              Bật hoặc ẩn dịch vụ hiển thị trên trang đặt lịch của khách.
            </span>
          </div>
        </div>

        <div>
          {services.map((s) => (
            <div key={s.id} className="service-admin-row">
              <div>
                <strong style={{ display: 'block', fontSize: 15 }}>{s.name}</strong>
                <span className="font-mono" style={{ fontSize: 12, color: '#52525B' }}>
                  {s.durationMin} phút • {money(s.price)}
                </span>
              </div>
              <button
                type="button"
                className={`badge-status ${s.active ? 'paid' : 'unpaid'}`}
                style={{ border: 0, cursor: 'pointer' }}
                onClick={() => toggle(s)}
              >
                {s.active ? 'Đang mở' : 'Đã ẩn'}
              </button>
            </div>
          ))}
        </div>
      </section>

      <form className="surface-card" onSubmit={save}>
        <h2 className="admin-toolbar-title">Thêm dịch vụ mới</h2>
        <div className="field-group">
          <label htmlFor="svc-name" className="field-label">
            Tên dịch vụ
          </label>
          <input
            id="svc-name"
            className="field-input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Ví dụ: Cắt + Uốn xoăn nhẹ"
            required
            minLength={2}
          />
        </div>
        <div className="field-group">
          <label htmlFor="svc-desc" className="field-label">
            Mô tả ngắn
          </label>
          <input
            id="svc-desc"
            className="field-input"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Tư vấn, cắt và tạo kiểu hoàn thiện"
          />
        </div>
        <div className="form-grid-2">
          <div className="field-group">
            <label htmlFor="svc-dur" className="field-label">
              Thời lượng (phút)
            </label>
            <input
              id="svc-dur"
              type="number"
              min={15}
              step={15}
              className="field-input font-mono"
              value={form.durationMin}
              onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })}
            />
          </div>
          <div className="field-group">
            <label htmlFor="svc-price" className="field-label">
              Giá (VNĐ)
            </label>
            <input
              id="svc-price"
              type="number"
              min={0}
              step={10000}
              className="field-input font-mono"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
            />
          </div>
        </div>
        {error && <div className="form-error-box">{error}</div>}
        <button type="submit" className="btn-primary" disabled={saving}>
          <Plus size={17} />
          <span>{saving ? 'Đang lưu...' : 'Thêm dịch vụ'}</span>
        </button>
      </form>
    </div>
  );
}
