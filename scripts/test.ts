// Runs Vitest. VS Code terminals on Windows may start in "c:\" rather than "C:\", which makes Vitest load itself twice
// and find no tests, so start it from the folder's true name.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";

const cwd = realpathSync.native(".").replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const { status } = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(status ?? 1);
