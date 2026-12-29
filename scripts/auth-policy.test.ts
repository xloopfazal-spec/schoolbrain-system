import assert from "node:assert/strict";
import test from "node:test";
import { loginCredentialsSchema, newPasswordSchema } from "../src/features/authentication/schemas/credentials";

test("password policy accepts Unicode and whitespace without altering them", () => {
  const password = "  تعلیم کا راستہ  ";
  assert.equal(newPasswordSchema.parse(password), password);
  assert.equal(newPasswordSchema.safeParse("🙂".repeat(15)).success, true);
  assert.equal(newPasswordSchema.safeParse("x".repeat(64)).success, true);
});

test("password policy rejects short and overlong passwords", () => {
  assert.equal(newPasswordSchema.safeParse("🙂".repeat(14)).success, false);
  assert.equal(newPasswordSchema.safeParse("x".repeat(257)).success, false);
});

test("login identifiers are normalized while password is unchanged", () => {
  const password = "  a long passphrase  ";
  assert.deepEqual(loginCredentialsSchema.parse({ schoolCode: " sbms-001 ", userId: " tch-001 ", password }), {
    schoolCode: "SBMS-001", userId: "TCH-001", password,
  });
});
