import type { AdminAppointmentsQuery } from './validation';

export const unpaidStatuses = ['UNPAID', 'PENDING', 'FAILED'];

export function appointmentSearchFilter(search: string): Record<string, unknown> {
  if (!search) return {};
  const literal = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { $or: ['customerName', 'phone', 'code'].map(field => ({ [field]: { $regex: literal, $options: 'i' } })) };
}

export function appointmentScopeFilter(query: AdminAppointmentsQuery, today: string): Record<string, unknown> {
  const filter = appointmentSearchFilter(query.search);
  if (query.scope === 'day') filter.dateKey = query.date;
  if (query.scope === 'upcoming') filter.dateKey = { $gte: today };
  if (query.status !== 'all') filter.status = query.status;
  return filter;
}

export function appointmentPaymentFilter(payment: AdminAppointmentsQuery['payment']): Record<string, unknown> {
  if (payment === 'paid') return { paymentStatus: 'PAID' };
  if (payment === 'unpaid') return { status: { $ne: 'CANCELLED' }, paymentStatus: { $in: unpaidStatuses } };
  return {};
}

export function vietnamMonthBounds(today: string) {
  const [year, month] = today.split('-').map(Number);
  const startKey = `${year}-${String(month).padStart(2, '0')}-01`;
  const nextKey = `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, '0')}-01`;
  return { startKey, nextKey, start: new Date(`${startKey}T00:00:00+07:00`), end: new Date(`${nextKey}T00:00:00+07:00`) };
}

type DailyAppointment = {
  price: number;
  status?: string | null;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
};

// Appointment values for the selected service date, not a cash-receipt ledger.
// Paid cancellations remain included in collected amounts and are flagged too.
export function summarizeDailyAppointments(date: string, appointments: readonly DailyAppointment[]) {
  const summary = {
    date, totalCount: 0, totalExpected: 0,
    qrPaid: 0, qrCount: 0, cashPaid: 0, cashCount: 0, otherPaid: 0, otherCount: 0,
    pendingAmount: 0, pendingCount: 0, cancelledCount: 0, cancelledPaid: 0, cancelledPaidCount: 0,
    actualCollected: 0, paidCount: 0,
  };
  for (const appointment of appointments) {
    const cancelled = appointment.status === 'CANCELLED';
    if (cancelled) summary.cancelledCount++;
    else {
      summary.totalCount++;
      summary.totalExpected += appointment.price;
      if (unpaidStatuses.includes(appointment.paymentStatus || '')) {
        summary.pendingCount++;
        summary.pendingAmount += appointment.price;
      }
    }
    if (appointment.paymentStatus !== 'PAID') continue;
    summary.paidCount++;
    summary.actualCollected += appointment.price;
    if (cancelled) {
      summary.cancelledPaidCount++;
      summary.cancelledPaid += appointment.price;
    }
    if (appointment.paymentMethod === 'SEPAY') {
      summary.qrCount++;
      summary.qrPaid += appointment.price;
    } else if (appointment.paymentMethod === 'CASH') {
      summary.cashCount++;
      summary.cashPaid += appointment.price;
    } else {
      summary.otherCount++;
      summary.otherPaid += appointment.price;
    }
  }
  return summary;
}
