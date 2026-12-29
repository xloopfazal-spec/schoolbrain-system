"use server";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { schoolSettingsSchema } from "@/features/school/settings-schema";
import { createEmailProvider } from "@/features/email/provider";
import { renderSchoolEmail } from "@/features/email/templates";
import { requireRole } from "../services/authorization";
import { consumeLoginLimit } from "../services/rate-limit";
import { hashPassword, verifyPassword } from "../services/password";
import { newPasswordSchema } from "../schemas/credentials";

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const expired = "This link has expired or was already used. Request a new link.";
async function send(
  email: string,
  purpose: string,
  payload: Record<string, string>,
  name: string,
  school: string,
) {
  const provider = createEmailProvider();
  const base = new URL(process.env.APP_URL || "http://localhost:3000");
  const token = randomBytes(32).toString("base64url");
  const key = digest(token);
  const path =
    purpose === "register"
      ? "/onboarding/school"
      : purpose === "invite"
        ? "/activate"
        : purpose === "reset"
          ? "/reset-password"
          : "/verify-email";
  const message = renderSchoolEmail({
    kind:
      purpose === "invite"
        ? "activation"
        : purpose === "reset"
          ? "password-reset"
          : "email-verification",
    to: email,
    name,
    school,
    loginId: payload.login || "New principal",
    actionUrl: new URL(path + "#" + token, base).href,
    expiresMinutes: 30,
  });
  const db = getDb();
  await db.emailChallenge.create({
    data: {
      digest: key,
      purpose,
      email,
      payload,
      expiresAt: new Date(Date.now() + 1800000),
    },
  });
  try {
    await provider.send(message);
  } catch {
    await db.emailChallenge.update({ where: { digest: key }, data: { used: true } });
    throw new Error("Delivery failed");
  }
}
export async function registerPrincipal(data: FormData) {
  const name = z.string().trim().min(1).max(120).safeParse(data.get("name"));
  const email = emailSchema.safeParse(data.get("email"));
  const password = newPasswordSchema.safeParse(data.get("password"));
  if (
    !name.success ||
    !email.success ||
    !password.success ||
    password.data !== data.get("confirmation")
  )
    return "Check your name, email and matching passwords (15–256 characters).";
  try {
    if (
      !(await consumeLoginLimit("school-registration", email.data, 3)) ||
      !(await consumeLoginLimit("registration-total", "new-schools", 100))
    )
      return "Too many requests. Try again later.";
    if (
      !(await getDb().user.findUnique({
        where: { email: email.data },
        select: { id: true },
      }))
    ) {
      await send(
        email.data,
        "register",
        { name: name.data, hash: await hashPassword(password.data) },
        name.data,
        "SchoolBrain AI",
      );
    }
    return "OK";
  } catch {
    return "Verification email could not be sent. Check the school's email configuration and try again.";
  }
}
export async function requestOwnEmail(data: FormData) {
  const actor = await requireRole("ADMIN");
  const email = emailSchema.safeParse(data.get("email"));
  const password = data.get("password");
  if (
    !email.success ||
    typeof password !== "string" ||
    !(await consumeLoginLimit("change-email", actor.id, 5))
  )
    return "Check your details or try again later.";
  const cred = await getDb().authCredential.findUniqueOrThrow({
    where: { membershipId: actor.id },
  });
  if (!cred.isActive || !(await verifyPassword(cred.passwordHash, password)))
    return "Password confirmation failed.";
  try {
    await send(
      email.data,
      "own-email",
      { member: actor.id, version: String(cred.sessionVersion) },
      "Principal",
      "SchoolBrain AI",
    );
    return "Check your mailbox to confirm this address.";
  } catch {
    return "Unable to send verification email. Check mail configuration.";
  }
}
export async function confirmOwnEmail(token: string) {
  try {
    const actor = await requireRole("ADMIN");
    await getDb().$transaction(async (tx) => {
      const row = await tx.emailChallenge.update({
        where: {
          digest: digest(token),
          purpose: "own-email",
          used: false,
          expiresAt: { gt: new Date() },
        },
        data: { used: true },
      });
      const payload = row.payload as Record<string, string>;
      if (
        actor.id !== payload.member ||
        String(actor.credential?.sessionVersion) !== payload.version
      )
        throw new Error();
      await tx.user.update({
        where: { id: actor.userId },
        data: { email: row.email, emailVerified: true },
      });
      await tx.authCredential.updateMany({
        where: { membership: { userId: actor.userId } },
        data: { sessionVersion: { increment: 1 } },
      });
      await tx.authAuditLog.create({
        data: {
          schoolId: actor.schoolId,
          actorMembershipId: actor.id,
          event: "EMAIL_VERIFIED",
          outcome: "SUCCESS",
        },
      });
    });
    return "Email verified. Sign in with your existing password.";
  } catch {
    return "Unable to verify. Open a fresh link while signed in as the requesting principal.";
  }
}
export async function finishSchool(token: string, data: FormData) {
  const school = schoolSettingsSchema.safeParse(Object.fromEntries(data));
  const year = z.string().trim().min(1).max(80).safeParse(data.get("year"));
  const start = z.iso.date().safeParse(data.get("start")),
    end = z.iso.date().safeParse(data.get("end"));
  const password = data.get("password");
  if (
    !school.success ||
    !year.success ||
    !start.success ||
    !end.success ||
    end.data <= start.data ||
    typeof password !== "string"
  )
    return { error: "Check the school details and academic dates." };
  try {
    const key = digest(token);
    const row = await getDb().emailChallenge.findFirst({
      where: {
        digest: key,
        purpose: "school-setup",
        used: false,
        expiresAt: { gt: new Date() },
      },
    });
    if (!row || !(await consumeLoginLimit("onboard", key, 6))) return { error: expired };
    const payload = row.payload as Record<string, string>;
    if (!(await verifyPassword(payload.hash, password)))
      return { error: "Enter the password chosen at registration." };
    await getDb().$transaction(async (tx) => {
      await tx.emailChallenge.update({
        where: { digest: key, used: false, expiresAt: { gt: new Date() } },
        data: { used: true, payload: {} },
      });
      const created = await tx.school.create({ data: school.data });
      const user = await tx.user.create({
        data: { name: payload.name, email: row.email, emailVerified: true },
      });
      await tx.schoolMembership.create({
        data: {
          schoolId: created.id,
          userId: user.id,
          schoolLoginId: "ADM-001",
          status: "ACTIVE",
          roles: { create: { role: "ADMIN" } },
          credential: {
            create: {
              passwordHash: payload.hash,
              isActive: true,
              activatedAt: new Date(),
            },
          },
        },
      });
      await tx.academicYear.create({
        data: {
          schoolId: created.id,
          name: year.data,
          startDate: new Date(start.data),
          endDate: new Date(end.data),
          isCurrent: true,
        },
      });
      await tx.authAuditLog.create({
        data: { schoolId: created.id, event: "SCHOOL_REGISTERED", outcome: "SUCCESS" },
      });
    });
    return { email: row.email };
  } catch {
    return {
      error: "Setup could not finish. Check for an existing account or school code.",
    };
  }
}

export async function sendInvitation(id: string) {
  const actor = await requireRole("ADMIN");
  const member = await getDb().schoolMembership.findFirst({
    where: {
      id,
      schoolId: actor.schoolId,
      status: { in: ["PENDING", "ACTIVE"] },
      credential: null,
      user: { status: "ACTIVE" },
    },
    include: { school: true, user: true },
  });
  if (!member?.user.email || !(await consumeLoginLimit("invite-email", id, 3)))
    throw new Error("Invitation unavailable");
  await send(
    member.user.email,
    "invite",
    {
      member: id,
      issuer: actor.id,
      school: actor.schoolId,
      login: member.schoolLoginId || "",
    },
    member.user.name,
    member.school.name,
  );
  await getDb().authAuditLog.create({
    data: {
      schoolId: actor.schoolId,
      actorMembershipId: actor.id,
      targetMembershipId: id,
      event: "INVITATION_SENT",
      outcome: "SUCCESS",
    },
  });
}
export async function requestRecovery(data: FormData) {
  const email = emailSchema.safeParse(data.get("email"));
  const generic = "If an eligible account exists, recovery instructions will be sent.";
  if (!email.success) return "Enter a valid email address.";
  try {
    createEmailProvider();
    if (await consumeLoginLimit("request-reset", email.data, 3)) {
      const members = await getDb().schoolMembership.findMany({
        where: {
          status: "ACTIVE",
          user: { email: email.data, emailVerified: true, status: "ACTIVE" },
          credential: { isActive: true },
          school: { isActive: true },
        },
        include: { user: true, school: true, credential: true },
      });
      for (const m of members)
        await send(
          email.data,
          "reset",
          {
            member: m.id,
            version: String(m.credential!.sessionVersion),
            login: m.schoolLoginId || "",
          },
          m.user.name,
          m.school.name,
        );
    }
  } catch {
    return "If you cannot receive a message, contact your school administrator.";
  }
  return generic;
}
export async function redeemEmailPassword(
  token: string,
  purpose: "invite" | "reset",
  password: string,
) {
  if (
    !newPasswordSchema.safeParse(password).success ||
    !["invite", "reset"].includes(purpose)
  )
    throw new Error(expired);
  const db = getDb(),
    key = digest(token);
  const row = await db.emailChallenge.findFirst({
    where: { digest: key, purpose, used: false, expiresAt: { gt: new Date() } },
  });
  if (!row) return false;
  const payload = row.payload as Record<string, string>;
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "SchoolMembership" WHERE id=${payload.member}::uuid FOR UPDATE`;
    await tx.emailChallenge.update({
      where: { digest: key, used: false, expiresAt: { gt: new Date() } },
      data: { used: true },
    });
    const m = await tx.schoolMembership.findUniqueOrThrow({
      where: { id: payload.member },
      include: { school: true, user: true, credential: true, roles: true },
    });
    if (
      !m.school.isActive ||
      m.user.status !== "ACTIVE" ||
      m.user.email !== row.email ||
      !m.roles.length
    )
      throw new Error(expired);
    if (purpose === "invite") {
      if (
        m.credential ||
        !["ACTIVE", "PENDING"].includes(m.status) ||
        m.schoolId !== payload.school
      )
        throw new Error(expired);
      await tx.user.update({
        where: { id: m.userId, email: row.email },
        data: { emailVerified: true },
      });
      await tx.schoolMembership.update({
        where: { id: m.id },
        data: { status: "ACTIVE" },
      });
      await tx.authCredential.create({
        data: {
          membershipId: m.id,
          passwordHash,
          isActive: true,
          activatedAt: new Date(),
        },
      });
    } else {
      if (!m.user.emailVerified || m.status !== "ACTIVE" || !m.credential?.isActive)
        throw new Error(expired);
      await tx.authCredential.update({
        where: { membershipId: m.id, sessionVersion: Number(payload.version) },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          sessionVersion: { increment: 1 },
        },
      });
    }
    await tx.accountSecurityToken.updateMany({
      where: { membershipId: m.id, consumedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.authAuditLog.create({
      data: {
        schoolId: m.schoolId,
        targetMembershipId: m.id,
        event: purpose === "invite" ? "ACTIVATION_COMPLETED" : "PASSWORD_RESET_COMPLETED",
        outcome: "SUCCESS",
      },
    });
  });
  return true;
}

export async function provisionMember(data: FormData) {
  const actor = await requireRole("ADMIN");
  const role = z.enum(["TEACHER", "STUDENT", "PARENT"]).safeParse(data.get("role"));
  const name = z.string().trim().min(1).max(120).safeParse(data.get("name"));
  const address = String(data.get("email") || "").trim();
  if (
    !role.success ||
    !name.success ||
    (address && !emailSchema.safeParse(address).success)
  )
    return "Check the name, role and email.";
  const email = address.toLowerCase() || null;
  try {
    const member = await getDb().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id=${actor.schoolId}::uuid FOR UPDATE`;
      const prefix = { TEACHER: "TCH", STUDENT: "STU", PARENT: "PAR" }[role.data];
      const schoolLoginId = prefix + "-" + randomBytes(5).toString("hex").toUpperCase();
      const user = await tx.user.create({ data: { email, name: name.data } });
      const member = await tx.schoolMembership.create({
        data: {
          userId: user.id,
          schoolId: actor.schoolId,
          schoolLoginId,
          status: "PENDING",
          roles: { create: { role: role.data } },
        },
      });
      const common = {
        schoolId: actor.schoolId,
        membershipId: member.id,
        fullName: name.data,
      };
      if (role.data === "PARENT") await tx.guardian.create({ data: common });
      if (role.data === "STUDENT")
        await tx.student.create({
          data: { ...common, admissionDate: new Date(), admissionNumber: schoolLoginId },
        });
      if (role.data === "TEACHER") {
        const staff = await tx.staff.create({
          data: {
            ...common,
            employeeCode: schoolLoginId,
            designation: "Teacher",
            joiningDate: new Date(),
            employmentType: "FULL_TIME",
          },
        });
        await tx.teacher.create({
          data: { schoolId: actor.schoolId, staffId: staff.id },
        });
      }
      await tx.authAuditLog.create({
        data: {
          schoolId: actor.schoolId,
          actorMembershipId: actor.id,
          targetMembershipId: member.id,
          event: "MEMBER_PROVISIONED",
          outcome: "SUCCESS",
        },
      });
      return member;
    });
    if (email) {
      try {
        await sendInvitation(member.id);
      } catch {
        return (
          "Pending account " +
          member.schoolLoginId +
          " created. Retry invitation from account management."
        );
      }
    }
    return (
      "Pending account " +
      member.schoolLoginId +
      " created. " +
      (email
        ? "Invitation accepted by mail server."
        : "Issue a private activation link after verifying identity.")
    );
  } catch {
    return "Account creation failed. Check for an existing identity before retrying.";
  }
}

export async function verifyRegistration(token:string){
 if(typeof token!=="string" || !/^[A-Za-z0-9_-]{43}$/.test(token))return false;
 const result=await getDb().emailChallenge.updateMany({where:{digest:digest(token),purpose:"register",used:false,expiresAt:{gt:new Date()}},data:{purpose:"school-setup"}});
 return result.count===1;
}
