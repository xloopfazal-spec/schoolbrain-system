import assert from "node:assert/strict";
import test from "node:test";
import { editHiddenInput } from "./auth-hidden-input";

test("hidden input preserves Unicode and spaces and ignores navigation keys", () => {
  let value = editHiddenInput("", " ", { name: "space" });
  value = editHiddenInput(value, "🙂", { name: undefined });
  assert.equal(editHiddenInput(value, "\u001b[A", { name: "up" }), value);
  assert.equal(editHiddenInput(value, undefined, { name: "backspace" }), " ");
  assert.equal(editHiddenInput(value, "x", { name: "x", ctrl: true }), value);
});
