import express from 'express';
import { registerPushToken } from '../controllers/pushTokenController';

const router = express.Router();

// POST /api/push-tokens
router.post('/', registerPushToken);

export default router;
