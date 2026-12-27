import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  LogOut,
  QrCode,
  RefreshCw,
  Scissors,
  Wallet,
} from 'lucide-react';
import {
  ADMIN_TOKEN_KEY,
  AdminStats,
  ApiError,
  Appointment,
  AppointmentListResponse,
  DailySummary,
  Shop,
  addDays,
  api,
  formatFullDate,
  formatShortDate,
  money,
  today,
} from '../types';
import { AdminDialog } from './admin/AdminDialog';
import { ServiceAdmin } from './admin/ServiceAdmin';

type Props = {
  shop: Shop;
  onHome: () => void;
};

type PayFilter = 'all' | 'unpaid' | 'paid';
type ScopeFilter = 'upcoming' | 'day' | 'all';
type StatusFilter = 'all' | 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
type AdminTab = 'appointments' | 'catalog';
type LoadRequest = {
  key: string;
  controller: AbortController;
  promise: Promise<void>;
  refreshAgain: boolean;
};

const EMPTY_SUMMARY = (date: string): DailySummary => ({
  date,
  totalCount: 0,
  totalExpected: 0,
  qrPaid: 0,
  qrCount: 0,
  cashPaid: 0,
  cashCount: 0,
  otherPaid: 0,
  otherCount: 0,
  pendingAmount: 0,
  pendingCount: 0,
  cancelledCount: 0,
  cancelledPaid: 0,
  cancelledPaidCount: 0,
  actualCollected: 0,
  paidCount: 0,
});

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

export function AdminDashboard({ shop, onHome }: Props) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(ADMIN_TOKEN_KEY));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [scope, setScope] = useState<ScopeFilter>('upcoming');
  const [auditDate, setAuditDate] = useState(today());
  const [search, setSearch] = useState('');
  const [payFilter, setPayFilter] = useState<PayFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [totalAppointments, setTotalAppointments] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState({ all: 0, paid: 0, unpaid: 0, cancelled: 0 });
  const [stats, setStats] = useState<AdminStats | null>(null);

  const [tab, setTab] = useState<AdminTab>('appointments');
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState('');
  const [savingId, setSavingId] = useState('');

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [detailTarget, setDetailTarget] = useState<Appointment | null>(null);
  const [collectTarget, setCollectTarget] = useState<Appointment | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const loadRequestRef = useRef<LoadRequest | null>(null);
  const mutationControllerRef = useRef<AbortController | null>(null);
  const mutationBusyRef = useRef(false);
  const loginControllerRef = useRef<AbortController | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const loadKey = JSON.stringify([token, scope, auditDate, search.trim(), statusFilter, payFilter, page]);
  const latestLoadKeyRef = useRef(loadKey);
  latestLoadKeyRef.current = loadKey;
  const loadLatestRef = useRef<(silent?: boolean, afterMutation?: boolean) => Promise<void>>(() => Promise.resolve());

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2800);
  }, []);

  const clearSession = useCallback(() => {
    tokenRef.current = null;
    loadRequestRef.current?.controller.abort();
    loadRequestRef.current = null;
    mutationControllerRef.current?.abort();
    mutationControllerRef.current = null;
    mutationBusyRef.current = false;
    loginControllerRef.current?.abort();
    loginControllerRef.current = null;
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setAppointments([]);
    setStats(null);
    setCounts({ all: 0, paid: 0, unpaid: 0, cancelled: 0 });
    setTotalAppointments(0);
    setTotalPages(1);
    setPage(1);
    setDetailTarget(null);
    setCollectTarget(null);
    setCancelTarget(null);
    setShowAuditModal(false);
    setLoadError('');
    setToast('');
    setSavingId('');
    setRefreshing(false);
    setLoggingIn(false);
    setPassword('');
    setTab('appointments');
    setToken(null);
  }, []);

  const load = useCallback(
    async (silent = false, afterMutation = false): Promise<void> => {
      if (!token || tokenRef.current !== token || latestLoadKeyRef.current !== loadKey || mutationBusyRef.current) return;
      const pending = loadRequestRef.current;
      if (pending && !pending.controller.signal.aborted) {
        if (pending.key === loadKey) {
          // A write that finished during an older read requires one fresh read.
          if (afterMutation) pending.refreshAgain = true;
          if (!silent) setRefreshing(true);
          return pending.promise;
        }
        pending.controller.abort();
      }

      const controller = new AbortController();
      const request: LoadRequest = { key: loadKey, controller, promise: Promise.resolve(), refreshAgain: false };
      loadRequestRef.current = request;
      if (!silent) setRefreshing(true);
      const isCurrent = () =>
        !controller.signal.aborted &&
        loadRequestRef.current === request &&
        tokenRef.current === token &&
        latestLoadKeyRef.current === loadKey;

      request.promise = (async () => {
        try {
          const params = new URLSearchParams({
            scope,
            date: auditDate,
            search: search.trim(),
            status: statusFilter,
            payment: payFilter,
            page: String(page),
            pageSize: String(pageSize),
          });
          const results = await Promise.allSettled([
            api<AppointmentListResponse>(`/admin/appointments/list?${params.toString()}`, { signal: controller.signal }),
            api<AdminStats>(`/admin/stats?date=${encodeURIComponent(auditDate)}`, { signal: controller.signal }),
          ]);
          if (!isCurrent()) return;
          const failure = results.find((result) => result.status === 'rejected' && result.reason instanceof ApiError && result.reason.status === 401)
            || results.find((result) => result.status === 'rejected');
          if (failure?.status === 'rejected' && failure.reason instanceof ApiError && failure.reason.status === 401) {
            clearSession();
            return;
          }
          const [listResult, summaryResult] = results;
          if (summaryResult.status === 'fulfilled') setStats(summaryResult.value);
          if (listResult.status === 'fulfilled') {
            const listRes = listResult.value;
            const lastPage = Math.max(1, listRes.totalPages || 1);
            const validPage = Math.min(page, lastPage);
            setTotalAppointments(listRes.total);
            setTotalPages(lastPage);
            setCounts(listRes.counts || { all: 0, paid: 0, unpaid: 0, cancelled: 0 });
            if (page !== validPage) {
              // Filtering or a payment/cancellation can remove the last page.
              // Reload its predecessor instead of leaving an empty page 2 / 1.
              setAppointments([]);
              setPage(validPage);
            } else {
              setAppointments(listRes.items);
              setDetailTarget((current) => current ? listRes.items.find((item) => item.id === current.id) || current : null);
              setCollectTarget((current) => {
                const updated = current && listRes.items.find((item) => item.id === current.id);
                return updated ? (updated.paymentStatus === 'PAID' || updated.status === 'CANCELLED' ? null : updated) : current;
              });
              setCancelTarget((current) => {
                const updated = current && listRes.items.find((item) => item.id === current.id);
                return updated ? (updated.status === 'CANCELLED' ? null : updated) : current;
              });
            }
          }
          setLoadError(failure?.status === 'rejected'
            ? (failure.reason instanceof Error ? failure.reason.message : 'Không tải được dữ liệu từ máy chủ.')
            : '');
        } catch (err) {
          if (isCurrent()) setLoadError(err instanceof Error ? err.message : 'Không tải được dữ liệu từ máy chủ.');
        } finally {
          if (loadRequestRef.current === request) {
            loadRequestRef.current = null;
            setRefreshing(false);
            if (request.refreshAgain && !controller.signal.aborted && tokenRef.current === token) await loadLatestRef.current(true);
          }
        }
      })();
      return request.promise;
    },
    [token, loadKey, scope, auditDate, search, statusFilter, payFilter, page, clearSession]
  );
  loadLatestRef.current = load;

  useEffect(() => {
    void load();
    return () => {
      loadRequestRef.current?.controller.abort();
    };
  }, [load]);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    loadRequestRef.current?.controller.abort();
    mutationControllerRef.current?.abort();
    loginControllerRef.current?.abort();
  }, []);

  // Auto-refresh every 15s while visible & on window focus/visibility return
  useEffect(() => {
    if (!token) return;
    const onVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') void load(true);
    };
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, 15000);
    document.addEventListener('visibilitychange', onVisibleOrFocus);
    window.addEventListener('focus', onVisibleOrFocus);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
      window.removeEventListener('focus', onVisibleOrFocus);
    };
  }, [token, load]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginControllerRef.current) return;
    const controller = new AbortController();
    loginControllerRef.current = controller;
    setLoggingIn(true);
    setLoginError('');
    try {
      const res = await api<{ token: string }>('/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      localStorage.setItem(ADMIN_TOKEN_KEY, res.token);
      tokenRef.current = res.token;
      setToken(res.token);
      setPassword('');
    } catch (err) {
      if (!controller.signal.aborted) setLoginError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      if (loginControllerRef.current === controller) {
        loginControllerRef.current = null;
        if (!controller.signal.aborted) setLoggingIn(false);
      }
    }
  };

  const updateAppt = async (
    id: string,
    body: Record<string, unknown>,
    message: string
  ) => {
    if (!token || tokenRef.current !== token || mutationBusyRef.current) return;
    const sessionToken = token;
    const controller = new AbortController();
    mutationBusyRef.current = true;
    mutationControllerRef.current = controller;
    // Don't let an older poll replace the result of this write.
    loadRequestRef.current?.controller.abort();
    setSavingId(id);
    try {
      const updated = await api<Appointment>(`/admin/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (controller.signal.aborted || tokenRef.current !== sessionToken) return;
      setAppointments((current) => current.map((item) => item.id === id ? updated : item));
      setDetailTarget((current) => current?.id === id ? updated : current);
      setCollectTarget((current) => current?.id === id ? null : current);
      setCancelTarget((current) => current?.id === id ? null : current);
      showToast(message);
    } catch (err) {
      if (controller.signal.aborted || tokenRef.current !== sessionToken) return;
      if (err instanceof ApiError && err.status === 401) clearSession();
      else showToast(err instanceof Error ? err.message : 'Không lưu được.');
    } finally {
      if (mutationControllerRef.current === controller) {
        mutationControllerRef.current = null;
        mutationBusyRef.current = false;
        if (!controller.signal.aborted && tokenRef.current === sessionToken) {
          setSavingId('');
          await loadLatestRef.current(true, true);
        }
      }
    }
  };

  const changeStatus = (appointment: Appointment, nextStatus: string) => {
    if (savingId || appointment.status === nextStatus) return;
    if (nextStatus === 'CANCELLED') setCancelTarget(appointment);
    else void updateAppt(appointment.id, { status: nextStatus }, 'Đã cập nhật trạng thái');
  };

  const audit = useMemo(() => {
    const summary = stats?.daily || stats?.dailySummary;
    return summary?.date === auditDate ? summary : EMPTY_SUMMARY(auditDate);
  }, [stats, auditDate]);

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
              Theo dõi lịch cắt tóc theo ngày hoặc toàn bộ các ngày và đối soát doanh thu tiền mặt / VietQR.
            </p>
          </div>

          <form onSubmit={login} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="field-group">
              <label htmlFor="admin-email" className="field-label">
                Email quản trị
              </label>
              <input
                id="admin-email"
                maxLength={254}
                autoComplete="username"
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
                maxLength={128}
                autoComplete="current-password"
                type="password"
                className="field-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {loginError && <div className="form-error-box" role="alert">{loginError}</div>}

            <button type="submit" className="btn-primary" disabled={loggingIn}>
              <span>{loggingIn ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
              <ArrowRight size={17} />
            </button>
          </form>

          <span className="font-mono" style={{ fontSize: 12, color: '#71717A' }}>
            Chỉ dành cho tài khoản quản trị được cửa hàng cấp.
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
      if (a.paymentStatus === 'PAID') {
        return <span className="badge-status cancelled">Đã hủy (đã thu)</span>;
      }
      return <span className="badge-status cancelled">Đã hủy</span>;
    }
    if (a.paymentStatus === 'PAID') {
      if (a.paymentMethod === 'SEPAY') {
        return <span className="badge-status paid">Đã trả trước (QR)</span>;
      }
      if (a.paymentMethod === 'CASH') {
        return <span className="badge-status paid">Đã thu tiền mặt</span>;
      }
      return <span className="badge-status paid">Đã thanh toán</span>;
    }
    if (a.paymentMethod === 'SEPAY') {
      return <span className="badge-status unpaid">Chờ chuyển khoản (QR)</span>;
    }
    return <span className="badge-status unpaid">Chờ thu tại quầy</span>;
  };

  const rangeStart = totalAppointments === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, totalAppointments);

  return (
    <div className="admin-shell">
      {/* Admin Sticky Header */}
      <header className="admin-header">
        <div className="barber-strip" aria-hidden="true">
          <div className="barber-strip-track" />
        </div>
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
              className={`nav-pill ${tab === 'catalog' ? 'active' : ''}`}
              onClick={() => setTab('catalog')}
            >
              <Scissors size={16} />
              <span>Dịch vụ</span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 40, padding: '6px 12px' }}
              onClick={() => void load(false)}
              disabled={refreshing}
              aria-label="Làm mới"
            >
              <RefreshCw size={15} className={refreshing ? 'spin-icon' : ''} />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              className="btn-dark"
              style={{ minHeight: 40 }}
              onClick={() => setShowAuditModal(true)}
            >
              <ClipboardCheck size={17} />
              <span>Chốt sổ kiểm kê ca</span>
            </button>

            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 40 }}
              onClick={onHome}
            >
              Trang khách
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 40, padding: '6px 10px' }}
              onClick={clearSession}
              title="Đăng xuất"
              aria-label="Đăng xuất"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="admin-main">
        {loadError && (
          <div className="admin-error-banner" role="alert">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={17} />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 34, padding: '4px 12px' }}
              onClick={() => void load(false)}
            >
              Thử lại
            </button>
          </div>
        )}

        {tab === 'appointments' ? (
          <>
            {/* Top 4-Card Revenue & Cashflow Audit Strip (for selected auditDate) */}
            <section aria-label="Kiểm kê doanh thu" className="admin-kpi-grid">
              <article className="kpi-card kpi-card-full-mobile">
                <header className="kpi-card-head">
                  <span className="kpi-label">Tổng doanh thu dự kiến</span>
                  <Wallet size={18} color="#A1000C" />
                </header>
                <p className="kpi-value font-mono">{money(audit.totalExpected)}</p>
                <span className="kpi-sub tabular-nums">
                  {audit.totalCount} đơn ngày {formatFullDate(auditDate)}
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
                <span className="kpi-sub tabular-nums">{audit.cashCount} đơn đã thu tiền mặt</span>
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

            {/* Filter Bar + Multi-day / All-days Appointments Table */}
            <section className="admin-table-section">
              <div className="admin-toolbar">
                <div className="admin-toolbar-left">
                  <h1 className="admin-toolbar-title">Danh sách lịch &amp; đơn cắt tóc</h1>

                  {/* Scope switcher: Upcoming / Specific Day / All Days */}
                  <div className="scope-pills" role="group" aria-label="Phạm vi ngày xem lịch">
                    <button
                      type="button"
                      className={`scope-pill ${scope === 'upcoming' ? 'active' : ''}`}
                      onClick={() => {
                        setScope('upcoming');
                        setPage(1);
                      }}
                    >
                      Hôm nay &amp; sắp tới
                    </button>
                    <button
                      type="button"
                      className={`scope-pill ${scope === 'day' ? 'active' : ''}`}
                      onClick={() => {
                        setScope('day');
                        setPage(1);
                      }}
                    >
                      Theo ngày
                    </button>
                    <button
                      type="button"
                      className={`scope-pill ${scope === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setScope('all');
                        setPage(1);
                      }}
                    >
                      Tất cả ngày
                    </button>
                  </div>

                  {/* Payment Filter Pills */}
                  <div className="filter-pills">
                    <button
                      type="button"
                      className={`filter-pill ${payFilter === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setPayFilter('all');
                        setPage(1);
                      }}
                    >
                      Tất cả ({counts.all})
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${payFilter === 'unpaid' ? 'active' : ''}`}
                      onClick={() => {
                        setPayFilter('unpaid');
                        setPage(1);
                      }}
                    >
                      Chờ thu tiền ({counts.unpaid})
                    </button>
                    <button
                      type="button"
                      className={`filter-pill ${payFilter === 'paid' ? 'active' : ''}`}
                      onClick={() => {
                        setPayFilter('paid');
                        setPage(1);
                      }}
                    >
                      Đã thanh toán ({counts.paid})
                    </button>
                  </div>
                </div>

                <div className="admin-toolbar-controls">
                  <div className="date-nav" title={scope === 'day' ? 'Ngày xem lịch & kiểm kê' : 'Ngày kiểm kê doanh thu'}>
                    <button
                      type="button"
                      className="date-nav-btn"
                      aria-label="Ngày trước"
                      onClick={() => {
                        setAuditDate((d) => addDays(d, -1));
                        setPage(1);
                      }}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <input
                      type="date"
                      aria-label="Ngày kiểm kê"
                      className="date-nav-input"
                      value={auditDate}
                      onChange={(e) => {
                        if (e.target.value) {
                          setAuditDate(e.target.value);
                          setPage(1);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="date-nav-btn"
                      aria-label="Ngày sau"
                      onClick={() => {
                        setAuditDate((d) => addDays(d, 1));
                        setPage(1);
                      }}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>

                  <select
                    className="select-compact"
                    aria-label="Lọc trạng thái lịch"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as StatusFilter);
                      setPage(1);
                    }}
                  >
                    <option value="all">Mọi trạng thái</option>
                    <option value="PENDING">Chờ xác nhận</option>
                    <option value="CONFIRMED">Đã xác nhận</option>
                    <option value="COMPLETED">Hoàn thành</option>
                    <option value="CANCELLED">Đã hủy</option>
                  </select>

                  <input
                    type="search"
                    maxLength={100}
                    className="search-box"
                    placeholder="Tìm tên, SĐT, mã đơn..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />

                  <span style={{ fontSize: 12, color: '#52525B' }}>
                    Thực thu ngày {formatShortDate(auditDate)}:{' '}
                    <strong className="font-mono" style={{ color: '#111111' }}>
                      {money(audit.actualCollected)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Desktop Table View */}
              <div className="table-scroll">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Mã đơn</th>
                      <th>Ngày &amp; Giờ</th>
                      <th>Khách hàng</th>
                      <th>Dịch vụ</th>
                      <th style={{ textAlign: 'right' }}>Số tiền</th>
                      <th>Thanh toán</th>
                      <th>Trạng thái</th>
                      <th style={{ textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appointments.map((a) => {
                      const apptDay = a.dateKey || a.date.slice(0, 10);
                      return (
                        <tr key={a.id}>
                          <td>
                            <span className="font-mono" style={{ color: '#52525B', fontSize: 13 }}>
                              {a.code}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span
                                className="font-mono"
                                style={{
                                  fontSize: 12,
                                  fontWeight: 600,
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  background: apptDay === today() ? '#FEE2E2' : '#F4F4F5',
                                  color: apptDay === today() ? '#7F1D1D' : '#27272A',
                                }}
                              >
                                {formatShortDate(apptDay)}
                              </span>
                              <span
                                className="font-mono"
                                style={{
                                  color:
                                    a.paymentStatus !== 'PAID' && a.status !== 'CANCELLED'
                                      ? '#A1000C'
                                      : '#111111',
                                  fontWeight: 600,
                                }}
                              >
                                {a.startTime}
                              </span>
                            </div>
                            <span style={{ display: 'block', fontSize: 11, color: '#71717A', marginTop: 2 }}>
                              {a.durationMin} phút
                            </span>
                          </td>
                          <td>
                            <strong style={{ display: 'block', fontSize: 14 }}>{a.customerName}</strong>
                            <span className="font-mono" style={{ fontSize: 12, color: '#52525B' }}>
                              {a.phone}
                            </span>
                            {a.note ? (
                              <span className="admin-note-preview" title={a.note}>
                                Ghi chú: {a.note}
                              </span>
                            ) : null}
                          </td>
                          <td style={{ color: '#52525B' }}>{a.service.name}</td>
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
                              disabled={Boolean(savingId)}
                              onChange={(e) => changeStatus(a, e.target.value)}
                            >
                              <option value="PENDING">Chờ xác nhận</option>
                              <option value="CONFIRMED">Đã xác nhận</option>
                              <option value="COMPLETED">Hoàn thành</option>
                              <option value="CANCELLED">Đã hủy</option>
                            </select>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                className="btn-secondary"
                                style={{ minHeight: 34, padding: '4px 10px', fontSize: 12, whiteSpace: 'nowrap' }}
                                onClick={() => setDetailTarget(a)}
                              >
                                <Eye size={14} />
                                <span>Chi tiết</span>
                              </button>
                              {a.paymentStatus !== 'PAID' && a.status !== 'CANCELLED' ? (
                                <button
                                  type="button"
                                  className="btn-collect"
                                  style={{ padding: '6px 10px' }}
                                  disabled={Boolean(savingId)}
                                  onClick={() => setCollectTarget(a)}
                                >
                                  {savingId === a.id ? 'Đang lưu...' : 'Thu tiền'}
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {!appointments.length && (
                  <div style={{ padding: 48, textAlign: 'center', color: '#71717A' }}>
                    <Calendar size={28} style={{ marginBottom: 8 }} />
                    <strong style={{ display: 'block', color: '#111111', marginBottom: 4 }}>
                      Không có lịch hẹn phù hợp
                    </strong>
                    <span>Thử chuyển sang "Tất cả ngày", đổi ngày hoặc bỏ bộ lọc tìm kiếm.</span>
                  </div>
                )}
              </div>

              {/* Mobile Card View (< 768px) */}
              <div className="admin-mobile-cards">
                {appointments.map((a) => {
                  const apptDay = a.dateKey || a.date.slice(0, 10);
                  return (
                    <article key={a.id} className="admin-mobile-card">
                      <header
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span
                              className="font-mono"
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: '2px 6px',
                                borderRadius: 4,
                                background: '#F4F4F5',
                                color: '#27272A',
                              }}
                            >
                              {formatShortDate(apptDay)}
                            </span>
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
                          <span style={{ fontSize: 12, color: '#52525B', display: 'block', marginTop: 2 }}>
                            {a.service.name} • {a.phone}
                          </span>
                          {a.note ? (
                            <span className="admin-note-preview" style={{ marginTop: 4 }}>
                              Ghi chú: {a.note}
                            </span>
                          ) : null}
                        </div>
                        <span className="font-mono" style={{ fontWeight: 600, flexShrink: 0 }}>
                          {money(a.price)}
                        </span>
                      </header>

                      <div style={{ display: 'flex', gap: 8 }}>
                        <select
                          className="select-compact"
                          style={{ flex: 1, minWidth: 0 }}
                          aria-label={`Trạng thái đơn ${a.code}`}
                          value={a.status}
                          disabled={Boolean(savingId)}
                          onChange={(e) => changeStatus(a, e.target.value)}
                        >
                          <option value="PENDING">Chờ xác nhận</option>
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
                          flexWrap: 'wrap',
                        }}
                      >
                        {renderPaymentBadge(a)}
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                            onClick={() => setDetailTarget(a)}
                          >
                            <Eye size={14} />
                            <span>Chi tiết</span>
                          </button>
                          {a.paymentStatus !== 'PAID' && a.status !== 'CANCELLED' ? (
                            <button
                              type="button"
                              className="btn-collect"
                              disabled={Boolean(savingId)}
                              onClick={() => setCollectTarget(a)}
                            >
                              {savingId === a.id ? 'Đang lưu...' : 'Thu tiền'}
                            </button>
                          ) : null}
                        </div>
                      </footer>
                    </article>
                  );
                })}

                {!appointments.length && (
                  <div style={{ padding: 32, textAlign: 'center', color: '#71717A' }}>
                    Không có lịch hẹn nào phù hợp bộ lọc hiện tại.
                  </div>
                )}
              </div>

              {/* Pagination Footer */}
              {totalAppointments > 0 && (
                <div className="admin-pagination">
                  <span className="tabular-nums" style={{ fontSize: 12, color: '#52525B' }}>
                    Hiển thị <strong style={{ color: '#111111' }}>{rangeStart}–{rangeEnd}</strong> / {totalAppointments} đơn
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={14} />
                      Trước
                    </button>
                    <span className="font-mono" style={{ fontSize: 12, fontWeight: 600 }}>
                      {page} / {totalPages}
                    </span>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: 34, padding: '4px 10px', fontSize: 12 }}
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Sau
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        ) : (
          <ServiceAdmin
            services={stats?.services || []}
            onChange={() => loadLatestRef.current(true, true)}
            onUnauthorized={clearSession}
          />
        )}
      </main>

      {/* Appointment Details Modal */}
      {detailTarget && (
        <AdminDialog
          title="Chi tiết lịch hẹn"
          label={`Chi tiết lịch hẹn ${detailTarget.code}`}
          closeLabel="Đóng chi tiết"
          onClose={() => setDetailTarget(null)}
        >
            <span className="font-mono" style={{ fontSize: 13, color: '#52525B' }}>
              Mã: {detailTarget.code}
            </span>

            <div className="summary-rows">
              <div className="summary-row">
                <span className="summary-row-label">Khách hàng</span>
                <span className="summary-row-val">{detailTarget.customerName}</span>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Số điện thoại</span>
                <a href={`tel:${detailTarget.phone}`} className="summary-row-val font-mono">
                  {detailTarget.phone}
                </a>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Ngày &amp; giờ hẹn</span>
                <span className="summary-row-val font-mono">
                  {formatFullDate(detailTarget.dateKey || detailTarget.date.slice(0, 10))} • {detailTarget.startTime}
                </span>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Dịch vụ</span>
                <span className="summary-row-val">
                  {detailTarget.service.name} ({detailTarget.durationMin} phút)
                </span>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Trạng thái lịch</span>
                <span className="summary-row-val">
                  {STATUS_LABELS[detailTarget.status] || detailTarget.status}
                </span>
              </div>
              <div className="summary-row">
                <span className="summary-row-label">Thanh toán</span>
                <span className="summary-row-val">{renderPaymentBadge(detailTarget)}</span>
              </div>
            </div>

            <div
              style={{
                background: '#F4F4F5',
                border: '1px solid #E4E4E7',
                borderRadius: 6,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600, color: '#52525B' }}>
                Ghi chú kiểu tóc từ khách
              </span>
              <span style={{ fontSize: 14, color: '#111111' }}>
                {detailTarget.note?.trim() ? detailTarget.note : 'Khách không để lại ghi chú.'}
              </span>
            </div>

            <div className="summary-total-row">
              <span className="summary-total-label">Thành tiền</span>
              <span className="summary-total-price font-mono">{money(detailTarget.price)}</span>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {detailTarget.paymentStatus !== 'PAID' && detailTarget.status !== 'CANCELLED' && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    const target = detailTarget;
                    setDetailTarget(null);
                    setCollectTarget(target);
                  }}
                >
                  Xác nhận đã thu tiền
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                style={{ width: '100%' }}
                onClick={() => setDetailTarget(null)}
              >
                Đóng
              </button>
            </div>
        </AdminDialog>
      )}

      {/* Payment Confirmation Modal */}
      {collectTarget && (
        <AdminDialog
          title="Xác nhận đã thu tiền"
          label="Xác nhận thu tiền"
          onClose={() => setCollectTarget(null)}
        >

            <p style={{ margin: 0, fontSize: 14, color: '#52525B' }}>
              Xác nhận đơn <strong className="font-mono">{collectTarget.code}</strong> của khách{' '}
              <strong>{collectTarget.customerName}</strong> với số tiền{' '}
              <strong className="font-mono" style={{ color: '#A1000C' }}>
                {money(collectTarget.price)}
              </strong>
              ?
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="btn-primary"
                disabled={Boolean(savingId)}
                onClick={async () => {
                  const target = collectTarget;
                  setCollectTarget(null);
                  await updateAppt(
                    target.id,
                    { paymentMethod: 'CASH', status: 'COMPLETED' },
                    'Đã ghi nhận thu tiền mặt'
                  );
                }}
              >
                <Banknote size={17} />
                <span>Đã thu tiền mặt tại quầy</span>
              </button>
              <button
                type="button"
                className="btn-dark"
                disabled={Boolean(savingId)}
                onClick={async () => {
                  const target = collectTarget;
                  setCollectTarget(null);
                  await updateAppt(
                    target.id,
                    { paymentMethod: 'SEPAY', status: 'COMPLETED' },
                    'Đã xác nhận chuyển khoản VietQR'
                  );
                }}
              >
                <QrCode size={17} />
                <span>Đã nhận chuyển khoản VietQR</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setCollectTarget(null)}
              >
                Hủy
              </button>
            </div>
        </AdminDialog>
      )}

      {cancelTarget && (
        <AdminDialog title="Xác nhận hủy lịch hẹn" onClose={() => setCancelTarget(null)}>
          <p style={{ margin: 0 }}>
            Hủy đơn <strong className="font-mono">{cancelTarget.code}</strong> của khách{' '}
            <strong>{cancelTarget.customerName}</strong> vào{' '}
            {formatFullDate(cancelTarget.dateKey || cancelTarget.date.slice(0, 10))}, {cancelTarget.startTime}?
          </p>
          <p style={{ margin: 0, color: '#52525B' }}>
            Khung giờ sẽ được mở lại để khách khác đặt lịch. Thông tin đơn vẫn được giữ trong lịch sử.
          </p>
          {cancelTarget.paymentStatus === 'PAID' && (
            <p className="form-error-box" role="note">
              Đơn này đã thanh toán {money(cancelTarget.price)}. Hủy lịch không tự động hoàn tiền; cần kiểm tra và xử lý với khách.
            </p>
          )}
          <div className="admin-dialog-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setCancelTarget(null)}
            >
              Giữ lịch hẹn
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={Boolean(savingId)}
              onClick={() => void updateAppt(cancelTarget.id, { status: 'CANCELLED' }, 'Đã hủy lịch hẹn')}
            >
              {savingId === cancelTarget.id ? 'Đang hủy...' : 'Xác nhận hủy lịch'}
            </button>
          </div>
        </AdminDialog>
      )}

      {/* Shift Audit Summary Modal */}
      {showAuditModal && (
        <AdminDialog
          title={`Kiểm kê doanh thu • ${formatFullDate(auditDate)}`}
          label="Chốt sổ kiểm kê ca"
          onClose={() => setShowAuditModal(false)}
        >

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
              {audit.cancelledPaidCount > 0 && (
                <div className="summary-row">
                  <span className="summary-row-label">Đơn đã hủy nhưng đã thu</span>
                  <span className="summary-row-val font-mono" style={{ color: '#B91C1C' }}>
                    {money(audit.cancelledPaid)} ({audit.cancelledPaidCount} đơn)
                  </span>
                </div>
              )}
            </div>

            <div className="summary-total-row">
              <span className="summary-total-label">Tổng đã thanh toán theo ngày hẹn</span>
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
                <span style={{ color: '#52525B' }}>Doanh thu thực nhận trong tháng</span>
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
        </AdminDialog>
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
