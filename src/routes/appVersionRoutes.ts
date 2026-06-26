import express from 'express';
import { getAppVersion } from '../controllers/appVersionController';

const router = express.Router();

// GET /api/app-version
router.get('/', getAppVersion);

export default router;
