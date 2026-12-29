import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { chromium } from "playwright";
import { assertDevelopmentDatabase } from "./db-target";
import { getDb } from "../src/lib/db";
async function run() {
  assertDevelopmentDatabase();
  assert.equal(process.env.EMAIL_PROVIDER, "mailpit");
  const db = getDb(),
    tag = randomUUID(),
    email = tag + "@example.com",
    code = "TEST-" + tag.slice(0, 12).toUpperCase();
  const updatedEmail = "updated-" + email,
    studentEmail = "student-" + email;
  const password = randomBytes(28).toString("hex");
  const browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(20000);
  async function mailLink(to: string, path: string) {
    for (let i = 0; i < 30; i++) {
      const list = await (await fetch("http://127.0.0.1:8025/api/v1/messages")).json();
      for (const msg of list.messages || []) {
        if (!msg.To.some((x: { Address: string }) => x.Address === to)) continue;
        const item = await (
          await fetch("http://127.0.0.1:8025/api/v1/message/" + msg.ID)
        ).json();
        const url = item.Text.match(/http:\/\/localhost:3000\/[^\s]+/)?.[0];
        if (url && new URL(url).pathname === path) return url;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw Error("Local test message missing");
  }
  try {
    await page.goto("http://localhost:3000/login");
    await page.getByRole("tab", { name: "New account" }).click();
    await page.locator('[name="name"]').fill("Synthetic Principal");
    await page.locator('[name="email"]').fill(email);
    await page.locator('[name="password"]').fill(password);
    await page.locator('[name="confirmation"]').fill(password);
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.getByRole("heading", { name: "Check your email" }).waitFor();
    await page.goto(await mailLink(email, "/onboarding/school"));
    await page.getByRole("button",{name:"Verify email",exact:true}).click();
    await page.getByLabel("School name").fill("Synthetic " + tag);
    await page.getByLabel("School code").fill(code);
    await page.getByText("Continue", { exact: true }).click();
    await page.getByText("Continue", { exact: true }).click();
    await page.getByLabel("Academic year", { exact: true }).fill("2026-2027");
    await page.getByLabel("Start date").fill("2026-04-01");
    await page.getByLabel("End date").fill("2027-03-31");
    await page.getByText("Continue", { exact: true }).click();
    await page.locator('[name="password"]').fill(password);
    await page.getByText("Finish setup").click();
    await page.waitForURL("**/admin");
    await page.goto("http://localhost:3000/admin/accounts");
    await page.getByText("Add school member", { exact: true }).click();
    await page.getByLabel("Full name", { exact: true }).fill("Synthetic Student");
    await page.getByLabel("Email (optional)").fill(studentEmail);
    await page.getByRole("button", { name: "Create member and invite" }).click();
    const student = await browser.newPage();
    await student.goto(await mailLink(studentEmail, "/activate"));
    await student.locator('[name="password"]').fill(password);
    await student.locator('[name="confirmation"]').fill(password);
    await student.getByRole("button", { name: "Activate account", exact: true }).click();
    await student.getByText("Your account is active.", { exact: false }).waitFor();
    console.log("Invitation redeemed.");
    await page.goto("http://localhost:3000/admin/settings/account");
    await page.getByLabel("Email address").fill(updatedEmail);
    await page.getByLabel("Current password").fill(password);
    await page.getByRole("button", { name: "Send verification email" }).click();
    await page.goto(await mailLink(updatedEmail, "/verify-email"));
    await page.getByRole("button", { name: "Verify email", exact: true }).click();
    await page.getByText("Email verified.", { exact: false }).waitFor();
    await page.goto("http://localhost:3000/login");
    await page.getByLabel("Email or User ID").fill(updatedEmail);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL("**/admin");
    await student.goto("http://localhost:3000/forgot-password");
    await student.getByLabel("Registered email").fill(studentEmail);
    await student.getByRole("button", { name: "Request reset link" }).click();
    await student.goto(await mailLink(studentEmail, "/reset-password"));
    const replacement = randomBytes(30).toString("hex");
    await student.locator('[name="password"]').fill(replacement);
    await student.locator('[name="confirmation"]').fill(replacement);
    await student.getByRole("button", { name: "Update password" }).click();
    await student
      .getByText("Your password has been updated.", { exact: false })
      .waitFor();
    await student.goto("http://localhost:3000/login");
    await student.getByLabel("Email or User ID").fill(studentEmail);
    await student.locator("#password").fill(replacement);
    await student.getByRole("button", { name: "Sign in", exact: true }).click();
    await student.waitForURL("**/student");
    console.log("Student reset and portal verified.");
    await student.getByRole("button",{name:/Synthetic Student/}).click();
    await student.getByRole("button",{name:"Sign out",exact:true}).click();
    await student.waitForURL(url=>url.pathname==="/login");
    console.log(
      "Registration email captured, school created, principal session established.",
    );
  } catch (error) {
    console.error(
      "Failed page",
      new URL(page.url()).pathname,
      await page.locator("[role=alert],[role=status]").allTextContents(),
    );
    throw error;
  } finally {
    await browser.close();
    const school = await db.school.findUnique({ where: { code } });
    if (school && school.name === "Synthetic " + tag) {
      await db.authAuditLog.deleteMany({ where: { schoolId: school.id } });
      await db.student.deleteMany({ where: { schoolId: school.id } });
      await db.authCredential.deleteMany({
        where: { membership: { schoolId: school.id } },
      });
      await db.membershipRole.deleteMany({ where: { schoolId: school.id } });
      await db.schoolMembership.deleteMany({ where: { schoolId: school.id } });
      await db.academicYear.deleteMany({ where: { schoolId: school.id } });
      await db.school.delete({ where: { id: school.id } });
      await db.user.deleteMany({
        where: {
          email: { in: [email, updatedEmail, studentEmail] },
          name: { in: ["Synthetic Principal", "Synthetic Student"] },
        },
      });
    }
    await db.emailChallenge.deleteMany({
      where: { email: { in: [email, updatedEmail, studentEmail] } },
    });
    await db.$disconnect();
  }
}
run().catch((error) => {
  console.error("Onboarding browser test failed:", error.name);
  process.exitCode = 1;
});
