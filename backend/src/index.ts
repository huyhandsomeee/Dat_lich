import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import { bookingInput, loginInput, serviceInput, servicePatch, appointmentPatch, isFutureSlot, shopToday, legacyAppointmentsQuery, adminAppointmentsQuery, adminStatsQuery, parseAdminQuery, staffInput, staffPatch } from './validation';
import { AdminUser, Appointment, Payment, Service, Staff, TimeLock, Types } from './models';
import { appointmentSearchFilter, appointmentScopeFilter, appointmentPaymentFilter, summarizeDailyAppointments, vietnamMonthBounds } from './adminAppointments';

export const app = express();
app.disable('x-powered-by');
const port = Number(process.env.PORT || 4000);
const jwtSecret = process.env.JWT_SECRET || 'local-development-secret-change-before-deploy';
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || !process.env.WEB_ORIGIN)) throw new Error('Production requires JWT_SECRET (32+ characters) and WEB_ORIGIN.');
app.use(cors({ origin: process.env.WEB_ORIGIN || true }));
app.use(express.json({ limit: '16kb' }));
app.use((_req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('Cache-Control', 'no-store'); next(); });

type AuthRequest = Request & { adminId?: string };
async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Đăng nhập để tiếp tục.' });
  let payload: string | jwt.JwtPayload;
  try { payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] }); }
  catch { return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.' }); }
  if (typeof payload === 'string' || !payload.sub || !mongoose.isValidObjectId(payload.sub)) return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
  // Database failures are server errors, not expired sessions. Leave the token
  // intact so a temporary outage does not force an otherwise valid admin out.
  if (!(await AdminUser.exists({ _id: payload.sub }))) return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
  req.adminId = payload.sub;
  next();
}
const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const timeLabel = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const keyFor = (day: string, minute: number) => `${day}_${timeLabel(minute)}`;
function slotKeys(day: string, startTime: string, duration: number) {
  const start = minutes(startTime); const end = start + duration; const keys: string[] = [];
  for (let t = Math.floor(start / 30) * 30; t < end; t += 30) keys.push(keyFor(day, t));
  return keys;
}
function slotsFor(duration: number) {
  const out: string[] = [];
  for (let t = 9 * 60; t + duration <= 20 * 60; t += 30) out.push(timeLabel(t));
  return out;
}
async function availableSlots(day: string, duration: number) {
  const candidates = slotsFor(duration);
  const keys = candidates.flatMap(slot => slotKeys(day, slot, duration));
  const occupied = new Set((await TimeLock.find({ key: { $in: keys } }).select('key').lean()).map(lock => lock.key));
  return candidates.filter(slot => isFutureSlot(day, slot) && slotKeys(day, slot, duration).every(key => !occupied.has(key)));
}
const makeCode = () => `MOC${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 900 + 100)}`;
function qrUrl(code: string, amount: number) {
  const account = process.env.SEPAY_BANK_ACCOUNT; const bank = process.env.SEPAY_BANK;
  if (!account || !bank) return null;
  const url = new URL('https://qr.sepay.vn/img');
  url.searchParams.set('acc', account); url.searchParams.set('bank', bank); url.searchParams.set('amount', String(amount)); url.searchParams.set('des', code);
  return url.toString();
}
function plain(doc: any): any {
  if (!doc) return doc;
  const raw = typeof doc.toObject === 'function' ? doc.toObject({ virtuals: true }) : doc;
  return { ...raw, id: String(raw._id ?? raw.id), _id: undefined };
}
function appointmentJson(doc: any) {
  const result = plain(doc);
  result.service = doc.serviceId && typeof doc.serviceId === 'object' && 'name' in doc.serviceId ? plain(doc.serviceId) : null;
  result.staff = doc.staffId && typeof doc.staffId === 'object' && 'name' in doc.staffId ? plain(doc.staffId) : null;
  result.date = `${result.dateKey}T00:00:00.000Z`;
  return result;
}

app.get('/api/health', (_req, res) => res.json({ ok: true, database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));
app.get('/api/public/shop', (_req, res) => res.json({
  name: process.env.SHOP_NAME || 'Barber Shop 1999',
  address: process.env.SHOP_ADDRESS || '244, Cụm 5, Tân Lập, Đan Phượng, Hà Nội',
  phone: process.env.SHOP_PHONE || '0988 199 999',
  hours: process.env.SHOP_HOURS || '08:30 – 21:00 hằng ngày',
  onlinePaymentConfigured: Boolean(process.env.SEPAY_BANK_ACCOUNT && process.env.SEPAY_BANK && process.env.SEPAY_WEBHOOK_TOKEN),
}));
app.get('/api/public/services', async (_req, res) => {
  const services = await Service.find({ active: true }).sort({ price: 1 }).lean();
  res.json(services.map(plain));
});
app.get('/api/public/slots', async (req, res) => {
  const parsed = z.object({ date: z.string().date(), serviceId: z.string().min(1) }).safeParse(req.query);
  if (!parsed.success || !mongoose.isValidObjectId(parsed.data?.serviceId)) return res.status(400).json({ error: 'Ngày hoặc dịch vụ không hợp lệ.' });
  const service = await Service.findOne({ _id: parsed.data.serviceId, active: true }).lean();
  if (!service) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });
  res.json({ slots: await availableSlots(parsed.data.date, service.durationMin) });
});
app.post('/api/public/bookings', async (req, res) => {
  const parsed = bookingInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin đặt lịch chưa hợp lệ.' });
  const input = parsed.data;
  if (input.payOnline && (!process.env.SEPAY_BANK_ACCOUNT || !process.env.SEPAY_BANK || !process.env.SEPAY_WEBHOOK_TOKEN)) return res.status(503).json({ error: 'Thanh toán trực tuyến chưa sẵn sàng. Vui lòng chọn thanh toán tại quầy.' });
  if (!mongoose.isValidObjectId(input.serviceId)) return res.status(404).json({ error: 'Dịch vụ hiện không khả dụng.' });
  const service = await Service.findOne({ _id: input.serviceId, active: true }).lean();
  if (!service) return res.status(404).json({ error: 'Dịch vụ hiện không khả dụng.' });
  if (!slotsFor(service.durationMin).includes(input.startTime)) return res.status(400).json({ error: 'Khung giờ nằm ngoài giờ hoạt động.' });
  const keys = slotKeys(input.date, input.startTime, service.durationMin);
  const token = new Types.ObjectId().toString();
  try {
    for (const key of keys) await TimeLock.create({ key, token });
  } catch (error: any) {
    await TimeLock.deleteMany({ token });
    if (error?.code === 11000) return res.status(409).json({ error: 'Khung giờ vừa được khách khác đặt. Vui lòng chọn giờ khác.' });
    throw error;
  }
  const code = makeCode();
  let appointment: any;
  try {
    appointment = await Appointment.create({ code, customerName: input.customerName, phone: input.phone, dateKey: input.date, startTime: input.startTime, durationMin: service.durationMin, price: service.price, note: input.note, status: 'CONFIRMED', paymentStatus: input.payOnline ? 'PENDING' : 'UNPAID', paymentMethod: input.payOnline ? 'SEPAY' : null, serviceId: service._id });
    await TimeLock.updateMany({ token }, { $set: { appointmentId: appointment._id } });
    if (input.payOnline) await Payment.create({ appointmentId: appointment._id, amount: appointment.price, method: 'SEPAY', status: 'PENDING', reference: code });
    appointment = await Appointment.findById(appointment._id).populate('serviceId').lean();
  } catch (error) {
    if (appointment?._id) await Appointment.deleteOne({ _id: appointment._id });
    await TimeLock.deleteMany({ token });
    throw error;
  }
  const qr = input.payOnline ? qrUrl(code, service.price) : null;
  res.status(201).json({ appointment: appointmentJson(appointment), payment: input.payOnline ? { qrUrl: qr, reference: code, amount: service.price, configured: Boolean(qr) } : null });
});

app.post('/api/payments/sepay/webhook', async (req, res) => {
  const configuredToken = process.env.SEPAY_WEBHOOK_TOKEN;
  if (!configuredToken) return res.status(503).json({ error: 'Thanh toán trực tuyến chưa được cấu hình.' });
  if (req.headers.authorization !== `Bearer ${configuredToken}`) return res.status(401).json({ error: 'Unauthorized' });
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return res.status(400).json({ error: 'Nội dung webhook không hợp lệ.' });
  const body = req.body as Record<string, unknown>;
  const content = String(body.content ?? body.description ?? body.transaction_content ?? '');
  const code = content.match(/MOC[A-Z0-9]+/)?.[0];
  const amount = Number(body.transferAmount ?? body.amount ?? body.transfer_amount ?? 0);
  const direction = String(body.transferType ?? body.type ?? '').toUpperCase();
  if (!code || !Number.isFinite(amount) || (direction && !['IN', 'CREDIT', 'INCOMING'].includes(direction))) return res.json({ received: true, matched: false });
  const payment = await Payment.findOne({ reference: code });
  if (!payment) return res.json({ received: true, matched: false });
  if (amount < payment.amount) return res.status(400).json({ error: 'Số tiền chuyển chưa đủ.' });
  const appointment = await Appointment.findById(payment.appointmentId);
  if (!appointment) return res.json({ received: true, matched: false });
  if (appointment.paymentStatus === 'PAID') return res.json({ received: true, matched: true, alreadyPaid: true });
  if (appointment.paymentStatus === 'REFUNDED') return res.status(409).json({ error: 'Lịch đã hoàn tiền, cần đối soát thủ công.' });
  if (payment.status !== 'PAID') {
    await Payment.updateOne({ _id: payment._id, status: { $ne: 'PAID' } }, { $set: { status: 'PAID', paidAt: new Date(), rawEvent: body } });
    }
  await Appointment.updateOne({ _id: payment.appointmentId }, { $set: { paymentStatus: 'PAID', paymentMethod: 'SEPAY' } });
  res.json({ received: true, matched: true });
});

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.' } });
app.post('/api/admin/login', loginLimiter, async (req, res) => {
  const parsed = loginInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Email hoặc mật khẩu không hợp lệ.' });
  const admin = await AdminUser.findOne({ email: parsed.data.email.toLowerCase() });
  if (!admin || !(await bcrypt.compare(parsed.data.password, admin.passwordHash))) return res.status(401).json({ error: 'Email hoặc mật khẩu chưa đúng.' });
  const token = jwt.sign({}, jwtSecret, { subject: String(admin._id), expiresIn: '12h' });
  res.json({ token, admin: { id: String(admin._id), name: admin.name, email: admin.email } });
});
app.get('/api/admin/me', requireAdmin, async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.adminId)) return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
  const admin = await AdminUser.findById(req.adminId).select('name email').lean();
  res.json(admin ? plain(admin) : null);
});
app.get('/api/admin/appointments', requireAdmin, async (req, res) => {
  const parsed = parseAdminQuery(legacyAppointmentsQuery, req.originalUrl);
  if (!parsed.success) return res.status(400).json({ error: 'Ngày hoặc từ khóa tìm kiếm không hợp lệ.' });
  const query: Record<string, unknown> = {
    dateKey: parsed.data.date,
    ...appointmentSearchFilter(parsed.data.search),
  };
  const appointments = await Appointment.find(query).populate('serviceId').populate('staffId').sort({ startTime: 1 }).lean();
  res.json(appointments.map(appointmentJson));
});
app.get('/api/admin/appointments/list', requireAdmin, async (req, res) => {
  const parsed = parseAdminQuery(adminAppointmentsQuery, req.originalUrl);
  if (!parsed.success) return res.status(400).json({ error: 'Tham số lọc lịch hẹn không hợp lệ.' });
  const { page, pageSize } = parsed.data;
  const scopeFilter = appointmentScopeFilter(parsed.data, shopToday());
  // Keep the status restriction in both parts of $and. Spreading an unpaid
  // filter over it would turn status=COMPLETED into all noncancelled statuses.
  const filter = { $and: [scopeFilter, appointmentPaymentFilter(parsed.data.payment)] };
  const [total, items, all, paid, unpaid, cancelled] = await Promise.all([
    Appointment.countDocuments(filter),
    Appointment.find(filter)
      .populate('serviceId')
      .populate('staffId')
      .sort({ dateKey: 1, startTime: 1, _id: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    Appointment.countDocuments(scopeFilter),
    Appointment.countDocuments({ $and: [scopeFilter, appointmentPaymentFilter('paid')] }),
    Appointment.countDocuments({ $and: [scopeFilter, appointmentPaymentFilter('unpaid')] }),
    Appointment.countDocuments({ $and: [scopeFilter, { status: 'CANCELLED' }] }),
  ]);
  res.json({
    items: items.map(appointmentJson),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
    counts: { all, paid, unpaid, cancelled },
  });
});
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  const parsed = parseAdminQuery(adminStatsQuery, req.originalUrl);
  if (!parsed.success) return res.status(400).json({ error: 'Ngày kiểm kê không hợp lệ.' });
  const todayKey = shopToday();
  const auditDate = parsed.data.date;
  const { startKey, nextKey, start, end } = vietnamMonthBounds(todayKey);
  const [monthlyAppointments, monthlyRevenue, todayAppointments, dayAppointments, services, staff] = await Promise.all([
    Appointment.countDocuments({ dateKey: { $gte: startKey, $lt: nextKey }, status: { $ne: 'CANCELLED' } }),
    Payment.aggregate([
      { $match: { status: 'PAID', paidAt: { $gte: start, $lt: end } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Appointment.countDocuments({ dateKey: todayKey, status: { $ne: 'CANCELLED' } }),
    Appointment.find({ dateKey: auditDate }).select('price status paymentStatus paymentMethod').lean(),
    Service.find().sort({ price: 1 }).lean(),
    Staff.find().sort({ name: 1 }).lean(),
  ]);
  res.json({
    monthlyAppointments,
    monthlyRevenue: monthlyRevenue[0]?.total || 0,
    todayAppointments,
    selectedDate: auditDate,
    daily: summarizeDailyAppointments(auditDate, dayAppointments),
    services: services.map(plain),
    staff: staff.filter(member => member.active).map(plain),
    allStaff: staff.map(plain),
  });
});
app.get('/api/admin/staff', requireAdmin, async (_req, res) => {
  const staff = await Staff.find().sort({ name: 1, _id: 1 }).lean();
  res.json(staff.map(plain));
});
app.post('/api/admin/staff', requireAdmin, async (req, res) => {
  const parsed = staffInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Tên thợ chưa hợp lệ.' });
  try { res.status(201).json(plain(await Staff.create(parsed.data))); }
  catch (error: any) { if (error?.code === 11000) return res.status(409).json({ error: 'Tên thợ đã tồn tại.' }); throw error; }
});
app.patch('/api/admin/staff/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Mã thợ không hợp lệ.' });
  const parsed = staffPatch.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thông tin thợ chưa hợp lệ.' });
  try {
    const member = await Staff.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { returnDocument: 'after', runValidators: true });
    if (!member) return res.status(404).json({ error: 'Không tìm thấy thợ.' });
    res.json(plain(member));
  } catch (error: any) {
    if (error?.code === 11000) return res.status(409).json({ error: 'Tên thợ đã tồn tại.' });
    throw error;
  }
});
app.patch('/api/admin/appointments/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });
  const parsed = appointmentPatch.safeParse(req.body);
  if (!parsed.success || (parsed.data.staffId && !mongoose.isValidObjectId(parsed.data.staffId))) return res.status(400).json({ error: 'Thông tin cập nhật chưa hợp lệ.' });
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });
  if (parsed.data.staffId && !(await Staff.exists({ _id: parsed.data.staffId, active: true }))) return res.status(400).json({ error: 'Thợ không tồn tại hoặc đã ngừng làm việc.' });
  if (parsed.data.paymentMethod && ((parsed.data.status || appointment.status) === 'CANCELLED')) return res.status(400).json({ error: 'Không thể thu tiền cho lịch đã hủy.' });
  if (parsed.data.paymentMethod && appointment.paymentStatus === 'PAID' && parsed.data.paymentMethod !== appointment.paymentMethod) return res.status(409).json({ error: 'Lịch đã thanh toán, không thể thay đổi phương thức.' });
  const wasCancelled = appointment.status === 'CANCELLED';
  if (wasCancelled && parsed.data.status && parsed.data.status !== 'CANCELLED') {
    const token = new Types.ObjectId().toString();
    try {
      for (const key of slotKeys(appointment.dateKey, appointment.startTime, appointment.durationMin)) await TimeLock.create({ key, token, appointmentId: appointment._id });
    } catch (error: any) {
      await TimeLock.deleteMany({ token });
      if (error?.code === 11000) return res.status(409).json({ error: 'Khung giờ đã được đặt trong lúc lịch này bị hủy.' });
      throw error;
    }
  }
  if (parsed.data.status) appointment.status = parsed.data.status;
  if (parsed.data.staffId !== undefined) appointment.staffId = parsed.data.staffId ? new Types.ObjectId(parsed.data.staffId) : null;
  if (parsed.data.paymentMethod) { appointment.paymentMethod = parsed.data.paymentMethod; appointment.paymentStatus = 'PAID'; }
  await appointment.save();
  if (parsed.data.status === 'CANCELLED') await TimeLock.deleteMany({ appointmentId: appointment._id });
  if (parsed.data.paymentMethod) {
    const existing = await Payment.findOne({ appointmentId: appointment._id, status: 'PAID' });
    if (!existing) {
      await Payment.updateMany({ appointmentId: appointment._id, status: 'PENDING' }, { $set: { status: 'FAILED' } });
      await Payment.create({ appointmentId: appointment._id, amount: appointment.price, method: parsed.data.paymentMethod, status: 'PAID', paidAt: new Date(), reference: `ADMIN-${appointment.code}-${Date.now()}` });
    }
  }
  const result = await Appointment.findById(appointment._id).populate('serviceId').populate('staffId').lean();
  res.json(appointmentJson(result));
});
app.post('/api/admin/services', requireAdmin, async (req, res) => {
  const parsed = serviceInput.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Thông tin dịch vụ chưa hợp lệ.' });
  try { res.status(201).json(plain(await Service.create(parsed.data))); }
  catch (error: any) { if (error?.code === 11000) return res.status(409).json({ error: 'Tên dịch vụ đã tồn tại.' }); throw error; }
});
app.patch('/api/admin/services/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });
  const parsed = servicePatch.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Thông tin dịch vụ chưa hợp lệ.' });
  const service = await Service.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { returnDocument: 'after', runValidators: true });
  if (!service) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });
  res.json(plain(service));
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if ((error as any)?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON không hợp lệ.' });
  if ((error as any)?.type === 'entity.too.large') return res.status(413).json({ error: 'Dữ liệu gửi lên quá lớn.' });
  if ((error as any)?.code === 11000) return res.status(409).json({ error: 'Dữ liệu đã tồn tại.' });
  console.error(error);
  res.status(500).json({ error: 'Máy chủ đang bận. Vui lòng thử lại.' });
});

async function start() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tiemtocmoc');
  await Promise.all([Service.init(), Staff.init(), Appointment.init(), Payment.init(), AdminUser.init(), TimeLock.init()]);
  app.listen(port, () => console.log(`Tiệm Tóc Mộc API listening on :${port}`));
}
if (process.env.NODE_ENV !== 'test') start().catch(error => { console.error('MongoDB connection failed:', error); process.exit(1); });
