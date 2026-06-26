// scripts/apply-pushtoken-turso.js
//
// One-off migration: creates the "PushToken" table on the PRODUCTION Turso DB.
// Prisma migrations target the local dev.db file, not Turso, so this table has
// to be applied directly. Safe to re-run (everything uses IF NOT EXISTS).
//
// Run once, from the backend folder:
//   node -r dotenv/config scripts/apply-pushtoken-turso.js
//
// Requires TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env (already present).

const { createClient } = require("@libsql/client");

async function main() {
    const url = process.env.TURSO_DATABASE_URL;
    const authToken = process.env.TURSO_AUTH_TOKEN;
    if (!url) throw new Error("TURSO_DATABASE_URL is missing in .env");

    const db = createClient({ url, authToken });

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "PushToken" (
            "id"        TEXT NOT NULL PRIMARY KEY,
            "token"     TEXT NOT NULL,
            "platform"  TEXT,
            "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await db.execute(
        `CREATE UNIQUE INDEX IF NOT EXISTS "PushToken_token_key" ON "PushToken"("token");`
    );
    await db.execute(
        `CREATE INDEX IF NOT EXISTS "PushToken_platform_idx" ON "PushToken"("platform");`
    );

    const check = await db.execute(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='PushToken';`
    );
    console.log(
        check.rows.length === 1
            ? "✅ PushToken table is present on Turso."
            : "❌ PushToken table was NOT created."
    );
}

main()
    .then(() => process.exit(0))
    .catch((e) => {
        console.error("Migration failed:", e);
        process.exit(1);
    });
