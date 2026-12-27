import { once } from 'node:events';
import path from 'node:path';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { createServer as createViteServer } from 'vite';
import { AdminUser, Appointment, Payment, Service, Staff, TimeLock } from '../backend/src/models';

// These settings are deliberate: this runner must never touch a user's .env DB.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'isolated-browser-test-only-secret-123456789';
process.env.WEB_ORIGIN = 'http://127.0.0.1:4176';
process.env.SHOP_NAME = 'Barber Shop 1999';
process.env.SHOP_ADDRESS = '244, Cụm 5, Tân Lập, Đan Phượng, Hà Nội';
process.env.SHOP_PHONE = '090 000 0000';
process.env.SEPAY_BANK_ACCOUNT = '';
process.env.SEPAY_BANK = '';
process.env.SEPAY_WEBHOOK_TOKEN = '';
const databaseName = `moc_admin_e2e_test_${process.pid}_${Date.now()}`;
await mongoose.connect(`mongodb://127.0.0.1:27017/${databaseName}`, { serverSelectionTimeoutMS: 5000 });
const { app } = await import('../backend/src/index');
await Promise.all([Service.init(), Staff.init(), Appointment.init(), Payment.init(), AdminUser.init(), TimeLock.init()]);
const password = 'BrowserTestPassword123!';
const passwordHash = await bcrypt.hash(password, 4);
function offsetDay(offset: number) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const date = new Date(`${today}T12:00:00+07:00`);
  date.setUTCDate(date.getUTCDate() + offset);
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}
async function resetFixtures() {
  if (mongoose.connection.name !== databaseName || !databaseName.startsWith('moc_admin_e2e_test_')) throw new Error('Unsafe E2E database');
  await Promise.all([AdminUser.deleteMany({}), Appointment.deleteMany({}), Payment.deleteMany({}), Service.deleteMany({}), Staff.deleteMany({}), TimeLock.deleteMany({})]);
  const [service, staff] = await Promise.all([
    Service.create({ name: 'Cắt tóc kiểm thử', description: 'Dịch vụ chỉ dành cho browser test', durationMin: 30, price: 100000 }),
    Staff.create({ name: 'Thợ Kiểm Thử' }),
    AdminUser.create({ email: 'browser@example.test', passwordHash, name: 'Admin Kiểm Thử' }),
  ]);
  const tomorrow = offsetDay(1), dayAfter = offsetDay(2), past = offsetDay(-1);
  const common = { serviceId: service._id, durationMin: 30, price: 100000, phone: '0912345678' };
  const a = await Appointment.create({ ...common, code: 'MOCE2ETOMORROW', customerName: 'Khách Ngày Mai', dateKey: tomorrow, startTime: '09:30', note: 'Giữ mái dài, cắt gọn hai bên.', status: 'CONFIRMED', paymentStatus: 'UNPAID' });
  const b = await Appointment.create({ ...common, code: 'MOCE2EDAYAFTER', customerName: 'Khách Ngày Kia', dateKey: dayAfter, startTime: '11:00', note: '', status: 'CONFIRMED', paymentStatus: 'UNPAID' });
  await Appointment.create({ ...common, code: 'MOCE2EPAST', customerName: 'Khách Lịch Cũ', dateKey: past, startTime: '10:00', status: 'COMPLETED', paymentStatus: 'UNPAID' });
  await TimeLock.create([
    { key: `${tomorrow}_09:30`, token: String(a._id), appointmentId: a._id },
    { key: `${dayAfter}_11:00`, token: String(b._id), appointmentId: b._id },
  ]);
  return { email: 'browser@example.test', password, serviceId: String(service._id), staffId: String(staff._id), tomorrow, dayAfter, past, tomorrowId: String(a._id) };
}
let fixtures = await resetFixtures();
const api = app.listen(0, '127.0.0.1');
await once(api, 'listening');
const apiPort = (api.address() as { port: number }).port;
const vite = await createViteServer({
  root: path.resolve('frontend'),
  cacheDir: path.resolve('frontend/node_modules/.vite-admin-e2e'),
  configFile: path.resolve('frontend/vite.config.ts'),
  clearScreen: false,
  define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('') },
  server: { host: '127.0.0.1', port: 4176, strictPort: true, proxy: { '/api': `http://127.0.0.1:${apiPort}` } },
  plugins: [{ name: 'isolated-e2e-fixtures', configureServer(server) {
    server.middlewares.use('/__e2e', async (req, res, next) => {
      try {
        if (req.url === '/ready') { res.end('ready'); return; }
        if (req.url === '/cleanup' && req.method === 'POST') {
          if (mongoose.connection.name !== databaseName || !databaseName.startsWith('moc_admin_e2e_test_')) throw new Error('Unsafe cleanup');
          await mongoose.connection.dropDatabase();
          res.end('cleaned'); return;
        }
        if (req.url === '/reset' && req.method === 'POST') {
          fixtures = await resetFixtures();
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(fixtures)); return;
        }
        next();
      } catch (error) { res.statusCode = 500; res.end(String(error)); }
    });
  } }],
});
await vite.listen();
// Wait for Vite's initial optimizer scan before signalling readiness/closing it.
await vite.environments.client.depsOptimizer?.scanProcessing;
console.log(`Isolated admin E2E server ready, database: ${databaseName}`);
let shuttingDown = false;
export async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    await vite.close();
    await new Promise<void>(resolve => { api.close(() => resolve()); api.closeIdleConnections(); });
    if (mongoose.connection.name === databaseName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  } finally { process.exitCode = 0; }
}
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
