// Creates the tables in the database named by DATABASE_URL.
import { readFileSync } from "node:fs";
import { closeDb, getDb } from "../src/lib/db.ts";

const schema = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8");
try {
  await getDb().transaction((tx) => tx.query(schema));
  console.log("The database is ready.");
} finally {
  await closeDb();
}
