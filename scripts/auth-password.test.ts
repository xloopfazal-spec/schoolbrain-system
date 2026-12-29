import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, verifyPassword, passwordNeedsRehash } from "../src/features/authentication/services/password";

test("Argon2id hashes use unique salts and verify without truncation", async () => {
  const password = "a fictional long passphrase 你好";
  const [a, b] = await Promise.all([hashPassword(password), hashPassword(password)]);
  assert.notEqual(a, b);
  assert.match(a, /^\$argon2id\$/);
  assert.equal(await verifyPassword(a, password), true);
  assert.equal(await verifyPassword(a, `${password} `), false);
  assert.equal(passwordNeedsRehash(a), false);
});
