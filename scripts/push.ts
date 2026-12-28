// Applies the migrations in supabase/migrations to the hosted database named by DATABASE_URL.
import { spawnSync } from "node:child_process";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set in .env.local.");
const url = new URL(process.env.DATABASE_URL);
// Migrations need a session of their own, which Supabase's pooler offers on port 5432 rather than 6543.
if (url.port === "6543") url.port = "5432";
const cli = "node_modules/supabase/dist/supabase.js";
const { status } = spawnSync(process.execPath, [cli, "db", "push", `--remote=${url.href}`, ...process.argv.slice(2)], { stdio: "inherit" });
process.exit(status ?? 1);
