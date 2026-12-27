import mongoose, { Schema, Types } from 'mongoose';

const serviceSchema = new Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  durationMin: { type: Number, required: true, min: 15 },
  price: { type: Number, required: true, min: 0 },
  active: { type: Boolean, default: true }
}, { timestamps: true });
serviceSchema.index({ name: 1 }, { unique: true });

const staffSchema = new Schema({ name: { type: String, required: true, trim: true }, active: { type: Boolean, default: true } }, { timestamps: true });
staffSchema.index({ name: 1 }, { unique: true });

const appointmentSchema = new Schema({
  code: { type: String, required: true, unique: true, index: true },
  customerName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, index: true },
  dateKey: { type: String, required: true },
  startTime: { type: String, required: true },
  durationMin: { type: Number, required: true },
  price: { type: Number, required: true },
  note: { type: String, default: '' },
  status: { type: String, enum: ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'], default: 'CONFIRMED' },
  paymentStatus: { type: String, enum: ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED'], default: 'UNPAID' },
  paymentMethod: { type: String, enum: ['SEPAY', 'CASH', 'CARD', 'OTHER'], default: null },
  serviceId: { type: Schema.Types.ObjectId, ref: 'Service', required: true },
  staffId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null }
}, { timestamps: true });
appointmentSchema.index({ dateKey: 1, startTime: 1 });

const paymentSchema = new Schema({
  appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment', required: true, index: true },
  amount: { type: Number, required: true },
  method: { type: String, enum: ['SEPAY', 'CASH', 'CARD', 'OTHER'], required: true },
  status: { type: String, enum: ['UNPAID', 'PENDING', 'PAID', 'FAILED', 'REFUNDED'], default: 'PENDING' },
  reference: { type: String, default: null },
  paidAt: { type: Date, default: null },
  rawEvent: { type: Schema.Types.Mixed, default: null }
}, { timestamps: true });
paymentSchema.index({ reference: 1 }, { unique: true, sparse: true });

const adminUserSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  name: { type: String, default: 'Chủ tiệm' }
}, { timestamps: true });

// A unique half-hour lock prevents overlapping bookings even when two customers
// submit at nearly the same time. Locks are removed if the booking is cancelled.
const timeLockSchema = new Schema({
  key: { type: String, required: true, unique: true },
  token: { type: String, required: true, index: true },
  appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment', default: null }
}, { timestamps: true });

export const Service = mongoose.models.Service || mongoose.model('Service', serviceSchema);
export const Staff = mongoose.models.Staff || mongoose.model('Staff', staffSchema);
export const Appointment = mongoose.models.Appointment || mongoose.model('Appointment', appointmentSchema);
export const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
export const AdminUser = mongoose.models.AdminUser || mongoose.model('AdminUser', adminUserSchema);
export const TimeLock = mongoose.models.TimeLock || mongoose.model('TimeLock', timeLockSchema);
export { Types };
