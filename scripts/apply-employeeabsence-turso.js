// scripts/apply-employeeabsence-turso.js
//
// One-off migration: creates the "EmployeeAbsence" table on the PRODUCTION Turso DB.
// Prisma migrations target the local dev.db file, not Turso, so this table has
// to be applied directly. Safe to re-run (everything uses IF NOT EXISTS).
//
// Run once, from the backend folder:
//   node -r dotenv/config scripts/apply-employeeabsence-turso.js
//
// Requires TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env.

const { createClient } = require("@libsql/client");

async function main() {
    const url = process.env.TURSO_DATABASE_URL;
    const authToken = process.env.TURSO_AUTH_TOKEN;
    if (!url) throw new Error("TURSO_DATABASE_URL is missing in .env");

    const db = createClient({ url, authToken });

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "EmployeeAbsence" (
            "id"         TEXT NOT NULL PRIMARY KEY,
            "employeeId" TEXT NOT NULL,
            "startDate"  TEXT NOT NULL,
            "endDate"    TEXT NOT NULL,
            "reason"     TEXT NOT NULL,
            "createdAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await db.execute(
        `CREATE INDEX IF NOT EXISTS "EmployeeAbsence_employeeId_endDate_idx" ON "EmployeeAbsence"("employeeId", "endDate");`
    );

    const check = await db.execute(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='EmployeeAbsence';`
    );
    console.log(
        check.rows.length === 1
            ? "✅ EmployeeAbsence table is present on Turso."
            : "❌ EmployeeAbsence table was NOT created."
    );
}

main()
    .then(() => process.exit(0))
    .catch((e) => {
        console.error("Migration failed:", e);
        process.exit(1);
    });
