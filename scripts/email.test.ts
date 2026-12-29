import assert from "node:assert/strict";
import test from "node:test";
import { renderSchoolEmail } from "../src/features/email/templates";

test("mail templates escape untrusted text and provide a plain-text version", () => {
  const message = renderSchoolEmail({ kind: "activation", to: "recipient@example.com", name: "<script>alert(1)</script>", school: "School & Co", loginId: "TEST-001", actionUrl: "https://example.com/activate?token=test&source=mail", expiresMinutes: 20 });
  assert.ok(!message.html.includes("<script>"));
  assert.ok(message.html.includes("&lt;script&gt;"));
  assert.ok(message.html.includes("School &amp; Co"));
  assert.ok(message.html.includes("token=test&amp;source=mail"));
  assert.ok(message.text.includes("School & Co"));
  assert.throws(() => renderSchoolEmail({ kind: "activation", to: "recipient@example.com", name: "A", school: "B", loginId: "C", actionUrl: "javascript:alert(1)" }));
});

test("Mailpit adapter rejects missing or unsafe configuration and propagates send failure", async () => {
  let attempts = 0;
  const fake = () => ({ sendMail: async () => { attempts++; throw new Error("synthetic delivery failure"); } });
  const before = { ...process.env };
  try {
    const { createEmailProvider } = await import("../src/features/email/provider");
    delete process.env.EMAIL_PROVIDER;
    assert.throws(() => createEmailProvider());
    process.env.EMAIL_PROVIDER = "mailpit";
    Reflect.set(process.env, "NODE_ENV", "production");
    assert.throws(() => createEmailProvider());
    Reflect.set(process.env, "NODE_ENV", "test");
    process.env.SMTP_HOST = "mail.example.com";
    assert.throws(() => createEmailProvider());
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.EMAIL_FROM = "school@example.com";
    const provider = createEmailProvider(fake);
    await assert.rejects(provider.send({ to: "recipient@example.com", subject: "Test", text: "Test", html: "<p>Test</p>" }));
    assert.equal(attempts, 1);
  } finally {
    for (const key of ["EMAIL_PROVIDER", "NODE_ENV", "SMTP_HOST", "EMAIL_FROM"]) {
      if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key];
    }
  }
});
