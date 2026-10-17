// src/controllers/absenceController.ts
import { Request, Response } from 'express';
import { prisma } from '../prisma/prisma';
import { isDateString, todaySalonDate } from '../lib/salonTime';
import { ABSENCE_REASONS, findConflictingReservations } from '../services/absenceService';

type AbsenceInput = { employeeIds: string[]; startDate: string; endDate: string; reason: string };

// Validates the body/query of create & conflict-preview requests.
function parseAbsenceInput(src: any): { input?: AbsenceInput; error?: string } {
    const raw = src.employeeIds ?? src.employeeId;
    const employeeIds = (Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [])
        .map((id: unknown) => String(id).trim())
        .filter(Boolean);
    const { startDate, endDate } = src;
    const reason = src.reason ?? 'urlaub';

    if (employeeIds.length === 0) return { error: 'employeeIds is required' };
    if (!isDateString(startDate) || !isDateString(endDate)) {
        return { error: 'startDate and endDate must be YYYY-MM-DD' };
    }
    if (startDate > endDate) return { error: 'startDate must not be after endDate' };
    if (!(ABSENCE_REASONS as readonly string[]).includes(reason)) {
        return { error: `reason must be one of: ${ABSENCE_REASONS.join(', ')}` };
    }
    return { input: { employeeIds: [...new Set(employeeIds)], startDate, endDate, reason } };
}

// GET /api/absences?from=YYYY-MM-DD — current and upcoming absences (public)
export const listAbsences = async (req: Request, res: Response) => {
    try {
        const from = isDateString(req.query.from) ? req.query.from : todaySalonDate();
        const absences = await prisma.employeeAbsence.findMany({
            where: { endDate: { gte: from } },
            orderBy: [{ startDate: 'asc' }, { employeeId: 'asc' }],
            select: { id: true, employeeId: true, startDate: true, endDate: true, reason: true },
        });
        return res.json(absences);
    } catch (e) {
        console.error('listAbsences error', e);
        return res.status(500).json({ error: 'Failed to fetch absences' });
    }
};

// GET /api/absences/conflicts?employeeIds=a,b&startDate=…&endDate=… — preview (admin)
export const previewConflicts = async (req: Request, res: Response) => {
    const { input, error } = parseAbsenceInput(req.query);
    if (!input) return res.status(400).json({ error });
    try {
        const conflicts = await findConflictingReservations(input.employeeIds, input.startDate, input.endDate);
        return res.json(conflicts);
    } catch (e) {
        console.error('previewConflicts error', e);
        return res.status(500).json({ error: 'Failed to check reservations' });
    }
};

// POST /api/absences — one absence per barber; returns the reservations to warn about (admin)
export const createAbsence = async (req: Request, res: Response) => {
    const { input, error } = parseAbsenceInput(req.body ?? {});
    if (!input) return res.status(400).json({ error });
    const { employeeIds, startDate, endDate, reason } = input;

    try {
        const overlapping = await prisma.employeeAbsence.findMany({
            where: {
                employeeId: { in: employeeIds },
                startDate: { lte: endDate },
                endDate: { gte: startDate },
            },
        });
        if (overlapping.length > 0) {
            return res.status(409).json({ error: 'Absence overlaps an existing absence', overlapping });
        }

        const absences = await prisma.$transaction(
            employeeIds.map((employeeId) =>
                prisma.employeeAbsence.create({ data: { employeeId, startDate, endDate, reason } })
            )
        );
        const conflicts = await findConflictingReservations(employeeIds, startDate, endDate);

        console.log(
            `Absence created: employees=${employeeIds.join(',')} ${startDate}..${endDate} reason=${reason} conflicts=${conflicts.length}`
        );
        return res.status(201).json({ absences, conflicts });
    } catch (e) {
        console.error('createAbsence error', e);
        return res.status(500).json({ error: 'Failed to create absence' });
    }
};

// DELETE /api/absences/:id (admin)
export const deleteAbsence = async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const existing = await prisma.employeeAbsence.findUnique({ where: { id } });
        if (!existing) return res.status(404).json({ error: 'Absence not found' });

        await prisma.employeeAbsence.delete({ where: { id } });
        console.log(`Absence deleted: id=${id} employee=${existing.employeeId} ${existing.startDate}..${existing.endDate}`);
        return res.status(204).send();
    } catch (e) {
        console.error('deleteAbsence error', e);
        return res.status(500).json({ error: 'Failed to delete absence' });
    }
};
