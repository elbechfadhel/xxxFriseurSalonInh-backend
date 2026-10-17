import express from 'express';
import {
    createReservation, createReservationWithCaptcha,
    deleteReservation,
    getAllReservations,
    getUpcomingReservations,
    updateReservation
} from '../controllers/reservationController';
import {getAvailabilityForDay} from "../controllers/availabilityController";

const router = express.Router();
router.post('/', createReservation);
router.post('/reservations-captcha', createReservationWithCaptcha);
router.get('/', getAllReservations);
router.get('/availability', getAvailabilityForDay)
router.delete('/:id', deleteReservation);
router.put('/:id', updateReservation);
router.get('/', getUpcomingReservations);


export default router;
