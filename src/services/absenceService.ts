// src/services/absenceService.ts
import { prisma } from '../prisma/prisma';
import { salonDaysRangeUtc } from '../lib/salonTime';

export const ABSENCE_REASONS = ['urlaub', 'krankheit', 'feiertag'] as const;

// Reservations used by the admin to block slots (customerName = reason). Not real customers.
const BLOCK_NAMES = ['__BLOCK__', 'urlaub', 'krankheit', 'feiertag'];

export function isBlockEntry(customerName: unknown): boolean {
    return typeof customerName === 'string' && BLOCK_NAMES.includes(customerName);
}

// Absence covering the given salon-local day for this barber, if any.
export function findAbsenceOn(employeeId: string, date: string) {
    return prisma.employeeAbsence.findFirst({
        where: { employeeId, startDate: { lte: date }, endDate: { gte: date } },
    });
}

// Real customer reservations of these barbers within the salon-local days from..to.
export function findConflictingReservations(employeeIds: string[], from: string, to: string) {
    return prisma.reservation.findMany({
        where: {
            employeeId: { in: employeeIds },
            date: salonDaysRangeUtc(from, to),
            customerName: { notIn: BLOCK_NAMES },
        },
        select: { id: true, customerName: true, phone: true, email: true, date: true, employeeId: true },
        orderBy: { date: 'asc' },
    });
}
