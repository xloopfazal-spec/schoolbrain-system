import { assertDevelopmentDatabase } from "./db-target";

assertDevelopmentDatabase();
for (const name of ["DATABASE_URL", "DIRECT_URL"] as const) {
  if (new URL(process.env[name] ?? "").searchParams.get("sslmode") !== "verify-full") {
    throw new Error(`${name} must use sslmode=verify-full.`);
  }
}
console.log("Both URLs match the development guard and use sslmode=verify-full.");
