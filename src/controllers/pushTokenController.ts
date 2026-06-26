// src/controllers/pushTokenController.ts
import { Request, Response } from 'express';
import { prisma } from '../prisma/prisma';

// Stores (or refreshes) an Expo push token for a device so the salon can later
// send remote push notifications (e.g. "new version available", promos…).
// Idempotent: the same token is upserted, never duplicated.
export const registerPushToken = async (req: Request, res: Response) => {
    const { token, platform } = req.body ?? {};

    if (!token || typeof token !== 'string') {
        return res.status(400).json({ error: 'token is required' });
    }

    const normalizedPlatform =
        platform === 'ios' || platform === 'android' ? platform : null;

    try {
        const saved = await prisma.pushToken.upsert({
            where: { token },
            update: { platform: normalizedPlatform },
            create: { token, platform: normalizedPlatform },
        });

        return res.json({ success: true, id: saved.id });
    } catch (e) {
        console.error('push token error:', e);
        return res.status(500).json({ error: 'Failed to save push token' });
    }
};
