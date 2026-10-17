// src/routes/absenceRoutes.ts
import express from 'express';
import { requireAdminToken } from '../middleware/auth';
import { createAbsence, deleteAbsence, listAbsences, previewConflicts } from '../controllers/absenceController';

const router = express.Router();

router.get('/', listAbsences);                                  // public: clients show the absences
router.get('/conflicts', requireAdminToken, previewConflicts);  // admin: reservations in a period
router.post('/', requireAdminToken, createAbsence);
router.delete('/:id', requireAdminToken, deleteAbsence);

export default router;
