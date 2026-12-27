import 'dotenv/config';
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AdminUser, Appointment, Payment, Service, Staff, TimeLock, Types } from './models';

const app = express();
const port = Number(process.env.PORT || 4000);
const jwtSecret = process.env.JWT_SECRET || 'local-development-secret-change-before-deploy';
app.use(cors({ origin: process.env.WEB_ORIGIN || true }));
app.use(express.json());

type AuthRequest = Request & { adminId?: string };
function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Đăng nhập để tiếp tục.' });
  try { req.adminId = (jwt.verify(token, jwtSecret) as { sub: string }).sub; next(); }
  catch { return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn.' }); }
}
const bookingInput = z.object({ serviceId: z.string().min(1), customerName: z.string().trim().min(2).max(80), phone: z.string().trim().regex(/^[+\d\s().-]{8,20}$/), date: z.string().date(), startTime: z.string().regex(/^\d{2}:\d{2}$/), note: z.string().max(500).optional().default(''), payOnline: z.boolean().default(false) });
const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const timeLabel = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const dateKey = (day: string | Date) => typeof day === 'string' ? day : day.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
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
  return candidates.filter(slot => slotKeys(day, slot, duration).every(key => !occupied.has(key)));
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
  if (doc.serviceId && typeof doc.serviceId === 'object') result.service = plain(doc.serviceId);
  if (doc.staffId && typeof doc.staffId === 'object') result.staff = plain(doc.staffId);
  result.date = `${result.dateKey}T00:00:00.000Z`;
  return result;
}

app.get('/api/health', (_req, res) => res.json({ ok: true, database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' }));
app.get('/api/public/shop', (_req, res) => res.json({ name: process.env.SHOP_NAME || 'Tiệm Tóc Mộc', address: process.env.SHOP_ADDRESS || '28 Nguyễn Thị Minh Khai, Quận 1, TP. Hồ Chí Minh', phone: process.env.SHOP_PHONE || '090 123 4567', hours: '09:00 – 20:00, Thứ 2 – Chủ nhật' }));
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
  if (configuredToken && req.headers.authorization !== `Bearer ${configuredToken}`) return res.status(401).json({ error: 'Unauthorized' });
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
  if (payment.status !== 'PAID') {
    await Payment.updateOne({ _id: payment._id, status: { $ne: 'PAID' } }, { $set: { status: 'PAID', paidAt: new Date(), rawEvent: body } });
    await Appointment.updateOne({ _id: payment.appointmentId }, { $set: { paymentStatus: 'PAID', paymentMethod: 'SEPAY' } });
  }
  res.json({ received: true, matched: true });
});

app.post('/api/admin/login', async (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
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
  const date = typeof req.query.date === 'string' ? req.query.date : dateKey(new Date());
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const query: Record<string, unknown> = { dateKey: date };
  if (search) query.$or = [{ customerName: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }, { phone: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') } }, { code: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }];
  const appointments = await Appointment.find(query).populate('serviceId').populate('staffId').sort({ startTime: 1 }).lean();
  res.json(appointments.map(appointmentJson));
});
app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
  const now = new Date(); const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthStartKey = dateKey(monthStart); const todayKey = dateKey(new Date());
  const [monthlyAppointments, monthlyRevenue, todayAppointments, services, staff] = await Promise.all([
    Appointment.countDocuments({ dateKey: { $gte: monthStartKey }, status: { $ne: 'CANCELLED' } }),
    Payment.aggregate([{ $match: { status: 'PAID', paidAt: { $gte: monthStart } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
    Appointment.countDocuments({ dateKey: todayKey, status: { $ne: 'CANCELLED' } }),
    Service.find().sort({ price: 1 }).lean(),
    Staff.find({ active: true }).sort({ name: 1 }).lean()
  ]);
  res.json({ monthlyAppointments, monthlyRevenue: monthlyRevenue[0]?.total || 0, todayAppointments, services: services.map(plain), staff: staff.map(plain) });
});
app.patch('/api/admin/appointments/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });
  const parsed = z.object({ status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']).optional(), staffId: z.string().nullable().optional(), paymentMethod: z.enum(['SEPAY', 'CASH', 'CARD', 'OTHER']).optional() }).safeParse(req.body);
  if (!parsed.success || (parsed.data.staffId && !mongoose.isValidObjectId(parsed.data.staffId))) return res.status(400).json({ error: 'Thông tin cập nhật chưa hợp lệ.' });
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) return res.status(404).json({ error: 'Không tìm thấy lịch hẹn.' });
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
  const parsed = z.object({ name: z.string().min(2), description: z.string().default(''), durationMin: z.number().int().min(15), price: z.number().int().min(0) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Thông tin dịch vụ chưa hợp lệ.' });
  try { res.status(201).json(plain(await Service.create(parsed.data))); }
  catch (error: any) { if (error?.code === 11000) return res.status(409).json({ error: 'Tên dịch vụ đã tồn tại.' }); throw error; }
});
app.patch('/api/admin/services/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });
  const parsed = z.object({ name: z.string().min(2).optional(), description: z.string().optional(), durationMin: z.number().int().min(15).optional(), price: z.number().int().min(0).optional(), active: z.boolean().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Thông tin dịch vụ chưa hợp lệ.' });
  const service = await Service.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true });
  if (!service) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });
  res.json(plain(service));
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: 'Máy chủ đang bận. Vui lòng thử lại.' });
});

async function start() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tiemtocmoc');
  await Promise.all([Service.init(), Staff.init(), Appointment.init(), Payment.init(), AdminUser.init(), TimeLock.init()]);
  app.listen(port, () => console.log(`Tiệm Tóc Mộc API listening on :${port}`));
}
start().catch(error => { console.error('MongoDB connection failed:', error); process.exit(1); });
