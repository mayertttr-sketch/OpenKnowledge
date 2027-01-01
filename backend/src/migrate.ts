import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { hash } from "@node-rs/argon2";
import { db } from "./db.js";
import { config } from "./config.js";
await db.query(
  "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
);
for (const name of (await readdir(resolve("migrations")))
  .filter((x) => x.endsWith(".sql"))
  .sort()) {
  if (
    !(await db.query("SELECT 1 FROM schema_migrations WHERE name=$1", [name]))
      .rowCount
  ) {
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query(await readFile(resolve("migrations", name), "utf8"));
      await client.query("INSERT INTO schema_migrations(name) VALUES($1)", [
        name,
      ]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }
}
if (config.ADMIN_EMAIL && config.ADMIN_PASSWORD) {
  await db.query(
    `INSERT INTO users(email,display_name,password_hash,system_role) VALUES(lower($1),$2,$3,'admin') ON CONFLICT(email) DO NOTHING`,
    [config.ADMIN_EMAIL, config.ADMIN_NAME, await hash(config.ADMIN_PASSWORD)],
  );
}
await db.end();
console.log("Migrations applied");
