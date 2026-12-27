export type Service = {
  id: string;
  name: string;
  description: string;
  durationMin: number;
  price: number;
  active?: boolean;
};

export type Shop = {
  name: string;
  address: string;
  phone: string;
  hours: string;
  onlinePaymentConfigured?: boolean;
};

export type Staff = {
  id: string;
  name: string;
  active?: boolean;
};

export type Appointment = {
  id: string;
  code: string;
  customerName: string;
  phone: string;
  date: string;
  dateKey?: string;
  startTime: string;
  durationMin: number;
  price: number;
  note?: string;
  status: 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | string;
  paymentStatus: 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED' | string;
  paymentMethod?: 'SEPAY' | 'CASH' | 'CARD' | 'OTHER' | string | null;
  service: Service;
  staff?: Staff | null;
};

export type BookingConfirmation = {
  appointment: Appointment;
  payment: {
    qrUrl: string | null;
    reference: string;
    amount: number;
    configured: boolean;
  } | null;
};

export type DailySummary = {
  date: string;
  totalCount: number;
  totalExpected: number;
  qrPaid: number;
  qrCount: number;
  cashPaid: number;
  cashCount: number;
  otherPaid: number;
  otherCount: number;
  pendingAmount: number;
  pendingCount: number;
  cancelledCount: number;
  cancelledPaid: number;
  cancelledPaidCount: number;
  actualCollected: number;
  paidCount: number;
};

export type AdminStats = {
  monthlyAppointments: number;
  monthlyRevenue: number;
  todayAppointments: number;
  selectedDate?: string;
  daily?: DailySummary;
  dailySummary?: DailySummary;
  services: Service[];
  staff: Staff[];
  allStaff?: Staff[];
};

export type AppointmentListResponse = {
  items: Appointment[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts?: {
    all: number;
    paid: number;
    unpaid: number;
    cancelled: number;
  };
  today?: string;
};

export const ADMIN_TOKEN_KEY = 'moc-admin-token';

export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || ''}/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(body.error || 'Có lỗi xảy ra. Vui lòng thử lại.', response.status);
  }
  return body as T;
}

export const money = (n: number) => `${new Intl.NumberFormat('vi-VN').format(n)}đ`;

export const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

export const addDays = (isoDate: string, offset: number) => {
  const d = new Date(`${isoDate}T12:00:00`);
  d.setDate(d.getDate() + offset);
  return localDate(d);
};

export const formatShortDate = (isoDate: string) => {
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
};

export const formatFullDate = (isoDate: string) => {
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
};

export const getQuickDates = () => {
  const base = today();
  const weekdays = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return [0, 1, 2].map((offset) => {
    const iso = addDays(base, offset);
    const dt = new Date(`${iso}T12:00:00`);
    const label = offset === 0 ? 'Hôm nay' : offset === 1 ? 'Ngày mai' : weekdays[dt.getDay()];
    return { iso, label, short: formatShortDate(iso) };
  });
};

export const STANDARD_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
];

export const DEFAULT_SHOP: Shop = {
  name: 'Barber Shop 1999',
  address: '244, Cụm 5, Tân Lập, Đan Phượng, Hà Nội',
  phone: '0988 199 999',
  hours: '08:30 – 21:00 hằng ngày',
};

export const FALLBACK_SERVICES: Service[] = [
  {
    id: 'cat-toc',
    name: 'Cắt tóc tạo kiểu',
    description: 'Tư vấn kiểu hợp khuôn mặt, cắt, xả sạch',
    durationMin: 30,
    price: 100000,
    active: true,
  },
  {
    id: 'combo-cat-goi-cao',
    name: 'Combo Cắt + Gội + Cạo',
    description: 'Cắt tạo kiểu, gội massage thư giãn, cạo râu',
    durationMin: 45,
    price: 150000,
    active: true,
  },
  {
    id: 'uon-nhuom',
    name: 'Uốn / Nhuộm tạo kiểu',
    description: 'Uốn phồng Hàn Quốc hoặc nhuộm thời trang',
    durationMin: 90,
    price: 350000,
    active: true,
  },
  {
    id: 'cao-rau-cham-soc',
    name: 'Cạo râu & Chăm sóc mặt',
    description: 'Ủ khăn nóng, cạo sạch, hút mụn & đắp mặt nạ',
    durationMin: 25,
    price: 80000,
    active: true,
  },
];
