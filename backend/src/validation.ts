import { z } from 'zod';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Mã tham chiếu không hợp lệ.');
export const dayInput = z.string().date('Ngày không hợp lệ.');
export const shopToday = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
export const isFutureSlot = (day: string, time: string, now = Date.now()) => new Date(`${day}T${time}:00+07:00`).getTime() > now;
export const bookingInput = z.object({
  serviceId: objectId,
  customerName: z.string().trim().min(2, 'Họ tên cần ít nhất 2 ký tự.').max(80, 'Họ tên tối đa 80 ký tự.').regex(/^[\p{L}\p{M} .’'-]+$/u, 'Họ tên chỉ được chứa chữ và dấu phân cách.'),
  phone: z.string().trim().max(20).regex(/^[+\d\s().-]+$/, 'Số điện thoại không hợp lệ.').transform(v => v.replace(/[\s().-]/g, '').replace(/^\+84/, '0')).pipe(z.string().regex(/^0[35789]\d{8}$/, 'Nhập số di động Việt Nam hợp lệ (10 số hoặc +84).')),
  date: dayInput.refine(v => v >= shopToday(), 'Không thể đặt lịch trong quá khứ.'),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Giờ không hợp lệ.'),
  note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự.').default(''),
  payOnline: z.boolean().default(false),
}).strict().refine(v => isFutureSlot(v.date, v.startTime), { message: 'Khung giờ đã qua. Vui lòng chọn giờ khác.', path: ['startTime'] });
export const loginInput = z.object({ email: z.string().trim().toLowerCase().email().max(254), password: z.string().min(1).max(128) }).strict();
const serviceFields = {
  name: z.string().trim().min(2, 'Tên dịch vụ cần ít nhất 2 ký tự.').max(100),
  description: z.string().trim().max(1000),
  durationMin: z.number().int().min(15).max(660),
  price: z.number().int().min(0).max(100000000),
};
export const serviceInput = z.object({ ...serviceFields, description: serviceFields.description.default('') }).strict();
export const servicePatch = z.object({ ...serviceFields, active: z.boolean() }).partial().strict().refine(v => Object.keys(v).length > 0, 'Cần ít nhất một trường cập nhật.');
export const appointmentPatch = z.object({ status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']).optional(), staffId: objectId.nullable().optional(), paymentMethod: z.enum(['SEPAY', 'CASH', 'CARD', 'OTHER']).optional() }).strict().refine(v => Object.keys(v).length > 0, 'Cần ít nhất một trường cập nhật.');

const searchQuery = z.string().trim().max(100).default('');
const positiveIntegerQuery = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive());
export const legacyAppointmentsQuery = z.object({ date: dayInput.default(shopToday), search: searchQuery }).strict();
export const adminStatsQuery = z.object({ date: dayInput.default(shopToday) }).strict();
export const adminAppointmentsQuery = z.object({
  scope: z.enum(['upcoming', 'day', 'all']).default('upcoming'),
  date: dayInput.default(shopToday),
  search: searchQuery,
  status: z.enum(['all', 'PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']).default('all'),
  payment: z.enum(['all', 'paid', 'unpaid']).default('all'),
  page: positiveIntegerQuery.default(1),
  pageSize: positiveIntegerQuery.pipe(z.number().max(100)).default(20),
}).strict().refine(v => Number.isSafeInteger((v.page - 1) * v.pageSize), 'Trang không hợp lệ.');
export type AdminAppointmentsQuery = z.infer<typeof adminAppointmentsQuery>;

// Read the original query so repeated keys and bracket notation cannot be
// collapsed or reinterpreted by an Express query parser before validation.
export function parseAdminQuery<T extends z.ZodObject>(schema: T, originalUrl: string) {
  const start = originalUrl.indexOf('?');
  const params = new URLSearchParams(start < 0 ? '' : originalUrl.slice(start + 1));
  const allowed = new Set(Object.keys(schema.shape));
  const query: Record<string, string> = Object.create(null);
  for (const [key, value] of params) {
    if (!allowed.has(key) || Object.hasOwn(query, key)) return schema.safeParse(null);
    query[key] = value;
  }
  return schema.safeParse(query);
}

const staffName = z.string().trim().min(2, 'Tên thợ cần ít nhất 2 ký tự.').max(80, 'Tên thợ tối đa 80 ký tự.');
export const staffInput = z.object({ name: staffName }).strict();
export const staffPatch = z.object({ name: staffName, active: z.boolean() }).partial().strict().refine(v => Object.keys(v).length > 0, 'Cần ít nhất một trường cập nhật.');
