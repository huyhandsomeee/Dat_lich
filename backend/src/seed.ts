import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { AdminUser, Appointment, Payment, Service, Staff, TimeLock } from './models';

async function main() {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/tiemtocmoc');
  await Promise.all([Service.init(), Staff.init(), Appointment.init(), Payment.init(), AdminUser.init(), TimeLock.init()]);
  const services = [
    { name: 'Cắt tóc', description: 'Tư vấn kiểu tóc, cắt và tạo kiểu hoàn thiện.', durationMin: 45, price: 150000 },
    { name: 'Cắt & gội', description: 'Cắt tóc kết hợp gội thư giãn, sấy tạo kiểu.', durationMin: 60, price: 220000 },
    { name: 'Uốn / nhuộm', description: 'Tư vấn và thực hiện theo chất tóc của bạn.', durationMin: 120, price: 650000 },
    { name: 'Tạo kiểu', description: 'Sấy và tạo kiểu cho dịp đặc biệt.', durationMin: 30, price: 100000 }
  ];
  for (const service of services) await Service.updateOne({ name: service.name }, { $setOnInsert: service }, { upsert: true });
  for (const name of ['Minh', 'Quân', 'Huy']) await Staff.updateOne({ name }, { $setOnInsert: { name } }, { upsert: true });
  const email = process.env.ADMIN_EMAIL || 'admin@tiemtocmoc.vn';
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'DoiMatKhau123!', 12);
  await AdminUser.updateOne({ email }, { $setOnInsert: { email, passwordHash, name: 'Chủ tiệm' } }, { upsert: true });
  console.log(`Seed complete. Admin: ${email}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => mongoose.disconnect());
