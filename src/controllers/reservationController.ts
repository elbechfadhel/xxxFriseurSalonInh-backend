import { Request, Response } from 'express';
import {normalizeToSlotStartUTC} from "../lib/time";
import { Prisma } from '@prisma/client';
import { prisma } from "../prisma/prisma";
import { toSalonDate } from "../lib/salonTime";
import { findAbsenceOn, isBlockEntry } from "../services/absenceService";
import { broadcastAvailabilityChanged } from "../lib/realtime";

// 409 body when the barber is absent that day (clients show the absence instead of "slot taken")
async function absenceConflict(employeeId: string, slotStart: Date) {
  const absence = await findAbsenceOn(employeeId, toSalonDate(slotStart));
  return absence
    ? { error: 'Employee is absent on this day', code: 'EMPLOYEE_ABSENT', absence }
    : null;
}
/*const RECAPTCHA_SECRET = process.env.RECAPTCHA_SECRET_KEY as string;*/

const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY as string;
// Create a new reservation
export const createReservation = async (req: Request, res: Response) => {
  try {
    const { customerName, email, phone, service, date, employeeId } = req.body;
    if (!date || !employeeId) return res.status(400).json({ error: 'Missing required fields' });

    const slotStart = normalizeToSlotStartUTC(date);

    if (!customerName) return res.status(400).json({ error: 'Missing customerName for guest' });

    // Admin slot blocks are allowed during an absence; real bookings are not
    if (!isBlockEntry(customerName)) {
      const absent = await absenceConflict(employeeId, slotStart);
      if (absent) return res.status(409).json(absent);
    }

    const reservation = await prisma.reservation.create({
      data: {
        customerName,
        email: email || null,
        phone: phone || null,
        service,
        date: slotStart,
        employeeId,
        verificationMethod: 'sms',
        customerId: null,
      },
    });

    broadcastAvailabilityChanged(employeeId, slotStart);
    return res.status(201).json(reservation);
  } catch (error: any) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Timeslot already taken' });
    }
    console.error('Error creating reservation:', error);
    return res.status(500).json({ error: 'Something went wrong.' });
  }
};
export const deleteReservation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.reservation.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Reservation not found' });
    }

    await prisma.reservation.delete({ where: { id } });
    broadcastAvailabilityChanged(existing.employeeId, existing.date);

    res.status(200).json({ message: 'Reservation deleted successfully' });
  } catch (error) {
    console.error('Error deleting reservation:', error);
    res.status(500).json({ error: 'Failed to delete reservation' });
  }
};

export const updateReservation = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { customerName, email, phone, service, date, employeeId } = req.body;

    const existing = await prisma.reservation.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Reservation not found' });
    }

    const updatedReservation = await prisma.reservation.update({
      where: { id },
      data: {
        customerName,
        email: email || null,
        phone: phone || null,
        service,
        // Same normalisation as on creation, so the unique slot constraint applies
        date: date ? normalizeToSlotStartUTC(date) : existing.date,
        employeeId
      },
    });

    // Both the freed slot and the newly taken one changed
    broadcastAvailabilityChanged(existing.employeeId, existing.date);
    broadcastAvailabilityChanged(updatedReservation.employeeId, updatedReservation.date);

    res.status(200).json(updatedReservation);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ error: 'Timeslot already taken' });
    }
    console.error('Error updating reservation:', error);
    res.status(500).json({ error: 'Failed to update reservation' });
  }
};




// Get reservations (optionally filtered by employeeId and/or date)
export const getUpcomingReservations = async (req: Request, res: Response) => {
  try {

    const { employeeId, date } = req.query;
    const where: any = {};

    if (employeeId) where.employeeId = String(employeeId);

    if (date) {
      const ymd = String(date); // expects YYYY-MM-DD or ISO
      const startOfDay = new Date(ymd + 'T00:00:00.000Z');
      const endOfDayExclusive = new Date(startOfDay);
      endOfDayExclusive.setUTCDate(startOfDay.getUTCDate() + 1);

      where.date = {
        gte: startOfDay,
        lt: endOfDayExclusive,
      };
    }

    const reservations = await prisma.reservation.findMany({
      where,
      orderBy: { date: 'asc' },
    });

    res.json(reservations);
  } catch (error) {
    console.error('Error fetching reservations:', error);
    res.status(500).json({ error: 'Failed to fetch reservations' });
  }
};
export const getAllReservations = async (req: Request, res: Response) => {
  try {
    const { employeeId } = req.query;

    const where: Prisma.ReservationWhereInput = {};

    if (employeeId) {
      where.employeeId = String(employeeId);
    }

    const now = new Date();
    const startOfTodayUTC = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );

    where.date = { gte: startOfTodayUTC };

    const reservations = await prisma.reservation.findMany({
      where,
      orderBy: { date: 'asc' },
    });

    res.json(reservations);
  } catch (error) {
    console.error('Error fetching upcoming reservations:', error);
    res.status(500).json({ error: 'Failed to fetch reservations' });
  }
};
export const createReservationWithCaptcha = async (req: Request, res: Response) => {
  try {
    const {
      customerName,
      email,
      phone,
      service,
      date,
      employeeId,
      captchaToken,
    } = req.body;

    if (!date || !employeeId || !captchaToken) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (!customerName) {
      return res.status(400).json({ error: 'Missing customerName' });
    }

    // 1) Verify captcha with Cloudflare Turnstile
    const params = new URLSearchParams();
    params.append('secret', TURNSTILE_SECRET);
    params.append('response', captchaToken);
// Optionally also send the client IP:
// params.append('remoteip', req.ip || '');

    const turnstileRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
    });

    const captchaResult = await turnstileRes.json();

    if (!captchaResult.success) {
      console.error('Turnstile failed:', captchaResult['error-codes']);
      return res.status(400).json({ error: 'Captcha verification failed' });
    }


    // (Optional) for v3 you might also check captchaResult.score here

    // 2) Normalize slot
    const slotStart = normalizeToSlotStartUTC(date);

    const absent = await absenceConflict(employeeId, slotStart);
    if (absent) {
      console.warn(`Reservation refused (captcha): employeeId=${employeeId} absent on ${absent.absence.startDate}..${absent.absence.endDate}`);
      return res.status(409).json(absent);
    }

    // 3) Create reservation as guest with verificationMethod 'captcha'
    const reservation = await prisma.reservation.create({
      data: {
        customerName,
        email: email || null,
        phone: phone || null,
        service,
        date: slotStart,
        employeeId,
        verificationMethod: 'account',
        customerId: null,
      },
    });

    console.log(
      `Reservation created (captcha): id=${reservation.id} employeeId=${employeeId} slot=${slotStart.toISOString()}`
    );
    broadcastAvailabilityChanged(employeeId, slotStart);
    return res.status(201).json(reservation);
  } catch (error: any) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      console.warn(
        `Reservation conflict (captcha): employeeId=${req.body?.employeeId} date=${req.body?.date} already taken`
      );
      return res.status(409).json({ error: 'Timeslot already taken' });
    }
    console.error('Error creating reservation with captcha:', error);
    return res.status(500).json({ error: 'Something went wrong.' });
  }
};

