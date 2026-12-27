import assert from 'node:assert/strict';
import { test } from 'node:test';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { once } from 'node:events';
import { AdminUser, Appointment, Payment, Service, Staff, TimeLock } from './models';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret-not-for-production-123456789';
delete process.env.SEPAY_WEBHOOK_TOKEN;
delete process.env.SEPAY_BANK;
delete process.env.SEPAY_BANK_ACCOUNT;
const { app } = await import('./index');

test('API regression: isolated MongoDB, real HTTP requests', async t => {
  // Never use the application's configured database, even when .env is present.
  const database = `moc_validation_test_${Date.now()}`;
  await mongoose.connect(`mongodb://127.0.0.1:27017/${database}`, { serverSelectionTimeoutMS: 5000 });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}/api`;
  let token = '';
  const request = async (path: string, body?: unknown, method = 'POST', auth = false) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() as any };
  };
  try {
    await Promise.all([Service.init(), Staff.init(), Appointment.init(), Payment.init(), AdminUser.init(), TimeLock.init()]);
    const service = await Service.create({ name: 'Test haircut', durationMin: 45, price: 150000 });
    const admin = await AdminUser.create({ email: 'test@example.com', passwordHash: await bcrypt.hash('TestPassword123!', 4) });
    const future = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
    const valid = { serviceId: String(service._id), customerName: 'Nguyễn Văn An', phone: '+84 912 345 678', date: future, startTime: '09:00', note: '', payOnline: false };
    await t.test('admin routes deny anonymous access', async () => {
      for (const path of ['/admin/me', '/admin/appointments', '/admin/stats']) assert.equal((await request(path, undefined, 'GET')).status, 401);
      assert.equal((await request('/admin/services', {})).status, 401);
    });
    await t.test('login rejects invalid email and wrong password; normalizes email', async () => {
      assert.equal((await request('/admin/login', { email: 'invalid', password: 'x' })).status, 400);
      assert.equal((await request('/admin/login', { email: 'test@example.com', password: 'wrong' })).status, 401);
      const login = await request('/admin/login', { email: ' TEST@EXAMPLE.COM ', password: 'TestPassword123!' });
      assert.equal(login.status, 200); token = login.body.token;
    });
    await t.test('customer fields reject malformed, missing, oversized and past values', async () => {
      for (const patch of [{ customerName: '  ' }, { customerName: '1234' }, { customerName: 'A'.repeat(81) }, { phone: '--------' }, { phone: 'abcdefghij' }, { phone: '0123456789' }, { note: 'x'.repeat(501) }, { date: '2020-01-01' }, { date: '2027-02-30' }, { startTime: '25:00' }, { startTime: '08:00' }, { serviceId: 'bad' }, { payOnline: 'true' }, { unexpected: true }]) {
        assert.equal((await request('/public/bookings', { ...valid, ...patch })).status, 400, JSON.stringify(patch));
      }
    });
    await t.test('unconfigured online payment and webhook fail closed', async () => {
      assert.equal((await request('/public/bookings', { ...valid, payOnline: true })).status, 503);
      assert.equal((await request('/payments/sepay/webhook', {})).status, 503);
    });
    let appointmentId = '';
    await t.test('parallel booking admits exactly one; phone is normalized; overlapping slot blocked', async () => {
      const results = await Promise.all([request('/public/bookings', valid), request('/public/bookings', valid)]);
      assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
      const booked = results.find(r => r.status === 201)!.body.appointment;
      appointmentId = booked.id; assert.equal(booked.phone, '0912345678');
      const slots = await request(`/public/slots?date=${future}&serviceId=${service._id}`, undefined, 'GET');
      assert.equal(slots.status, 200); assert.ok(!slots.body.slots.includes('09:00')); assert.ok(!slots.body.slots.includes('09:30'));
    });
    await t.test('admin query, service fields and empty patches are validated', async () => {
      assert.equal((await request('/admin/appointments?date=bad', undefined, 'GET', true)).status, 400);
      for (const body of [{ name: '  ', durationMin: 30, price: 100 }, { name: 'Name', durationMin: 661, price: 100 }, { name: 'Name', durationMin: 30, price: -1 }, { name: 'Name', durationMin: 30.5, price: 100 }, { name: 'Name', durationMin: 30, price: 100000001 }]) assert.equal((await request('/admin/services', body, 'POST', true)).status, 400);
      assert.equal((await request(`/admin/services/${service._id}`, {}, 'PATCH', true)).status, 400);
      assert.equal((await request(`/admin/appointments/${appointmentId}`, { staffId: String(new mongoose.Types.ObjectId()) }, 'PATCH', true)).status, 400);
    });
    await t.test('cancellation releases locks, restore conflicts, cash collection is idempotent', async () => {
      assert.equal((await request(`/admin/appointments/${appointmentId}`, { status: 'CANCELLED' }, 'PATCH', true)).status, 200);
      assert.equal(await TimeLock.countDocuments({ appointmentId }), 0);
      const second = await request('/public/bookings', valid); assert.equal(second.status, 201);
      assert.equal((await request(`/admin/appointments/${appointmentId}`, { status: 'CONFIRMED' }, 'PATCH', true)).status, 409);
      const id = second.body.appointment.id;
      for (let i = 0; i < 2; i++) assert.equal((await request(`/admin/appointments/${id}`, { status: 'COMPLETED', paymentMethod: 'CASH' }, 'PATCH', true)).status, 200);
      assert.equal(await Payment.countDocuments({ appointmentId: id, status: 'PAID' }), 1);
    });
    await t.test('admin list supports upcoming, day, all scopes, filters, pagination, and stats dailySummary', async () => {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      const dayAfter = new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10);
      await Appointment.create({ serviceId: service._id, durationMin: 30, price: 100000, phone: '0911111111', code: 'MOCPAST01', customerName: 'Khách Hôm Qua', dateKey: yesterday, startTime: '10:00', status: 'COMPLETED', paymentStatus: 'PAID', paymentMethod: 'CASH' });
      await Appointment.create({ serviceId: service._id, durationMin: 30, price: 100000, phone: '0922222222', code: 'MOCDAYAFTER', customerName: 'Khách Sắp Tới', dateKey: dayAfter, startTime: '11:00', status: 'CONFIRMED', paymentStatus: 'UNPAID' });

      const upcoming = await request('/admin/appointments/list?scope=upcoming', undefined, 'GET', true);
      assert.equal(upcoming.status, 200);
      assert.ok(upcoming.body.items.some((a: any) => a.code === 'MOCDAYAFTER'));
      assert.ok(!upcoming.body.items.some((a: any) => a.code === 'MOCPAST01'));

      const allDays = await request('/admin/appointments/list?scope=all', undefined, 'GET', true);
      assert.equal(allDays.status, 200);
      assert.ok(allDays.body.items.some((a: any) => a.code === 'MOCPAST01'));
      assert.ok(allDays.body.items.some((a: any) => a.code === 'MOCDAYAFTER'));

      const byDay = await request(`/admin/appointments/list?scope=day&date=${yesterday}`, undefined, 'GET', true);
      assert.equal(byDay.status, 200);
      assert.equal(byDay.body.items.length, 1);
      assert.equal(byDay.body.items[0].code, 'MOCPAST01');

      const statsDay = await request(`/admin/stats?date=${yesterday}`, undefined, 'GET', true);
      assert.equal(statsDay.status, 200);
      assert.equal(statsDay.body.daily.cashPaid, 100000);
      assert.equal(statsDay.body.daily.cashCount, 1);

      const newStaff = await request('/admin/staff', { name: 'Thợ Mới' }, 'POST', true);
      assert.equal(newStaff.status, 201);
      const patchedStaff = await request(`/admin/staff/${newStaff.body.id}`, { active: false }, 'PATCH', true);
      assert.equal(patchedStaff.status, 200);
      assert.equal(patchedStaff.body.active, false);
    });
    await t.test('configured webhook rejects missing auth; login limiter returns 429', async () => {
      process.env.SEPAY_WEBHOOK_TOKEN = 'test-webhook-only';
      assert.equal((await request('/payments/sepay/webhook', {})).status, 401);
      delete process.env.SEPAY_WEBHOOK_TOKEN;
      let status = 0;
      for (let i = 0; i < 21; i++) status = (await request('/admin/login', { email: 'test@example.com', password: 'wrong' })).status;
      assert.equal(status, 429);
    });
    await t.test('deleted admin token no longer authorizes requests', async () => {
      await AdminUser.deleteOne({ _id: admin._id });
      assert.equal((await request('/admin/stats', undefined, 'GET', true)).status, 401);
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
