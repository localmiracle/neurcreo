import { readdir, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { db } from "../server/db";
try {
  await db.begin(async (t) => {
    await t`select pg_advisory_xact_lock(82643213)`;
    await t`create table if not exists studio_migrations(name text primary key,hash text not null,at timestamptz default now())`;
    for (const name of (await readdir("db"))
      .filter((x) => x.endsWith(".sql"))
      .sort()) {
      const source = await readFile("db/" + name, "utf8");
      const hash = createHash("sha256").update(source).digest("hex");
      const [old] =
        await t`select hash from studio_migrations where name=${name}`;
      if (old && old.hash !== hash)
        throw new Error("Changed migration " + name);
      if (!old) {
        await t.unsafe(source);
        await t`insert into studio_migrations(name,hash) values(${name},${hash})`;
        console.log("Applied", name);
      }
    }
  });
} finally {
  await db.end();
}
