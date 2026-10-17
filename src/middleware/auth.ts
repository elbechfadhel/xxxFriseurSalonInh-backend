// middleware/auth.ts
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export const verifyAdmin = (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.sendStatus(401);

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET!);
        if ((decoded as any).role !== 'admin') return res.sendStatus(403);
        next();
    } catch (err) {
        return res.sendStatus(403);
    }
};

// Same check as the admin portal (ProtectedRoute): a token must be present,
// it is NOT verified, so admins with an old/expired saved token keep working.
// Not a real protection — switch to verifyAdmin once everyone can log in again.
export const requireAdminToken = (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.sendStatus(401);
    next();
};
