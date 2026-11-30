import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import postgres from "postgres";
const base = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!base) throw new Error("DATABASE_URL required for browser tests");
const schema = "browser_" + randomUUID().replaceAll("-", ""),
  db = postgres(base, { max: 1, onnotice: () => {} }),
  url = new URL(base);
const assets = await mkdtemp(path.join(tmpdir(), "studio-e2e-"));
url.searchParams.set("options", "-c search_path=" + schema + ",public");
const env = {
  ...process.env,
  DATABASE_URL: url.toString(),
  STORAGE_DRIVER: "local",
  ASSET_DIR: assets,
  PLAY_ALLOW_PUBLISH: "false",
};
let made = false;
function run(args: string[]) {
  const r = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (r.error) throw r.error;
  if (r.status !== 0)
    throw new Error("Test command exited " + String(r.status));
}
try {
  await db.unsafe("create schema " + schema);
  made = true;
  run(["--import", "tsx", "scripts/migrate.ts"]);
  run([
    "node_modules/@playwright/test/cli.js",
    "test",
    ...process.argv.slice(2),
  ]);
} finally {
  if (made) await db.unsafe("drop schema " + schema + " cascade");
  await db.end();
  await rm(assets, { recursive: true, force: true });
}
