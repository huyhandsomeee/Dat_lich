import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { AdminUser, Appointment, Payment, Service, Staff, TimeLock } from './models';

async function main() {
  if (process.env.NODE_ENV === 'production' && (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === 'DoiMatKhau123!' || process.env.ADMIN_PASSWORD.length < 12)) throw new Error('Production seed requires ADMIN_EMAIL and a non-default ADMIN_PASSWORD of at least 12 characters.');
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tiemtocmoc');
  await Promise.all([Service.init(), Staff.init(), Appointment.init(), Payment.init(), AdminUser.init(), TimeLock.init()]);
  const services = [
    { name: 'Cắt tóc tạo kiểu', description: 'Tư vấn kiểu hợp khuôn mặt, cắt, xả sạch', durationMin: 30, price: 100000 },
    { name: 'Combo Cắt + Gội + Cạo', description: 'Cắt tạo kiểu, gội massage thư giãn, cạo râu', durationMin: 45, price: 150000 },
    { name: 'Uốn / Nhuộm tạo kiểu', description: 'Uốn phồng Hàn Quốc hoặc nhuộm thời trang', durationMin: 90, price: 350000 },
    { name: 'Cạo râu & Chăm sóc mặt', description: 'Ủ khăn nóng, cạo sạch, hút mụn & đắp mặt nạ', durationMin: 25, price: 80000 },
  ];
  for (const service of services) await Service.updateOne({ name: service.name }, { $setOnInsert: service }, { upsert: true });
  for (const name of ['Minh', 'Quân', 'Huy']) await Staff.updateOne({ name }, { $setOnInsert: { name } }, { upsert: true });
  const email = (process.env.ADMIN_EMAIL || 'admin@tiemtocmoc.vn').trim().toLowerCase();
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'DoiMatKhau123!', 12);
  await AdminUser.updateOne({ email }, { $setOnInsert: { email, passwordHash, name: 'Chủ tiệm' } }, { upsert: true });
  console.log(`Seed complete. Admin: ${email}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => mongoose.disconnect());
