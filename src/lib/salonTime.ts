// src/lib/salonTime.ts
// Salon-local calendar helpers. The salon is in Germany: absences are whole
// days in Europe/Berlin, while reservations are stored as UTC instants.

export const SALON_TIME_ZONE = 'Europe/Berlin';

// Booking grid shown by the clients: 30-minute slots, first at 09:30, last starting at 19:00.
const FIRST_SLOT = { h: 9, m: 30 };
const LAST_SLOT = { h: 19, m: 0 };
const SLOT_MINUTES = 30;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateString(value: unknown): value is string {
    if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
    const d = new Date(value + 'T00:00:00.000Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// "YYYY-MM-DD" of the given instant, as seen in the salon's time zone.
export function toSalonDate(instant: Date): string {
    // en-CA formats as YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: SALON_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(instant);
}

export function todaySalonDate(): string {
    return toSalonDate(new Date());
}

// Offset (ms) between the salon's wall clock and UTC at the given instant.
function salonOffsetMs(instant: Date): number {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: SALON_TIME_ZONE,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).formatToParts(instant);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return asUtc - instant.getTime();
}

// UTC instant of a salon-local wall-clock time on the given day.
export function salonLocalToUtc(date: string, hour: number, minute: number): Date {
    const [y, mo, d] = date.split('-').map(Number);
    const guess = Date.UTC(y, mo - 1, d, hour, minute, 0, 0);
    // Two passes handle the DST switch correctly
    let utc = guess - salonOffsetMs(new Date(guess));
    utc = guess - salonOffsetMs(new Date(utc));
    return new Date(utc);
}

// All slot start instants (ISO, UTC) of a salon-local day.
export function daySlotsIso(date: string): string[] {
    const slots: string[] = [];
    for (let min = FIRST_SLOT.h * 60 + FIRST_SLOT.m; min <= LAST_SLOT.h * 60 + LAST_SLOT.m; min += SLOT_MINUTES) {
        slots.push(salonLocalToUtc(date, Math.floor(min / 60), min % 60).toISOString());
    }
    return slots;
}

// UTC range [start, end) covering salon-local days from..to (inclusive).
export function salonDaysRangeUtc(from: string, to: string): { gte: Date; lt: Date } {
    const next = new Date(to + 'T00:00:00.000Z');
    next.setUTCDate(next.getUTCDate() + 1);
    return {
        gte: salonLocalToUtc(from, 0, 0),
        lt: salonLocalToUtc(next.toISOString().slice(0, 10), 0, 0),
    };
}
