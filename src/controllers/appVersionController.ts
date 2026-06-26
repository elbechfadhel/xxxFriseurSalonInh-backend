// src/controllers/appVersionController.ts
import { Request, Response } from 'express';

// Returns the latest published app version and the minimum version still
// supported. The mobile app compares its own installed version against these
// values to show a "soft" (optional) or "force" (blocking) update prompt.
//
// All values come from env vars so a new release only needs an env change
// (no redeploy of code logic):
//   APP_LATEST_VERSION         e.g. "4.1.0"
//   APP_MIN_SUPPORTED_VERSION  e.g. "4.0.0"
//   IOS_APP_STORE_ID           numeric App Store id (e.g. "1234567890")
//   ANDROID_PACKAGE            e.g. "de.xxxfriseursalon.app"
export const getAppVersion = (_req: Request, res: Response) => {
    const latest = process.env.APP_LATEST_VERSION ?? '1.0.0';
    const minSupported = process.env.APP_MIN_SUPPORTED_VERSION ?? '1.0.0';
    const iosAppStoreId = process.env.IOS_APP_STORE_ID ?? '';
    const androidPackage = process.env.ANDROID_PACKAGE ?? 'de.xxxfriseursalon.app';

    return res.json({
        latest,
        minSupported,
        iosUrl: iosAppStoreId
            ? `itms-apps://apps.apple.com/app/id${iosAppStoreId}`
            : null,
        androidUrl: `market://details?id=${androidPackage}`,
    });
};
