import type { PrismaClient } from "../../src/generated/prisma/client";
import { guardians, id, principal, students, teacherLoginId, teachers } from "./demo-data";
import { ensureSeedRows } from "./seed-utils";

export async function seedUsers(prisma: PrismaClient, schoolId: string): Promise<void> {
  const identities = [
    { name: principal.name, loginId: principal.loginId, email: principal.email, role: "ADMIN" as const },
    ...teachers.map((teacher, offset) => {
      const loginId = teacherLoginId(offset + 1);
      return {
        name: `${teacher.firstName} ${teacher.lastName}`,
        loginId,
        email: `${loginId.toLowerCase()}@schoolbrain.example.com`,
        role: "TEACHER" as const,
      };
    }),
    ...students.map((student) => ({
      name: student.name,
      loginId: student.loginId,
      email: null,
      role: "STUDENT" as const,
    })),
    ...guardians.map((guardian) => ({
      name: guardian.name,
      loginId: guardian.loginId,
      email: guardian.email,
      role: "PARENT" as const,
    })),
  ] as const;

  const userRows = identities.map((person) => ({
    id: id.user(person.loginId),
    name: person.name,
    email: person.email,
    emailVerified: false,
    status: "ACTIVE" as const,
  }));
  const membershipRows = identities.map((person) => ({
    id: id.membership(schoolId, person.loginId),
    schoolId,
    userId: id.user(person.loginId),
    schoolLoginId: person.loginId,
    status: "ACTIVE" as const,
  }));
  const roleRows = identities.map((person) => {
    const membershipId = id.membership(schoolId, person.loginId);
    return {
      id: id.role(membershipId, person.role),
      schoolId,
      membershipId,
      role: person.role,
    };
  });

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo users",
      userRows,
      (data) => tx.user.createMany({ data, skipDuplicates: true }),
      (ids) => tx.user.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.name === expected.name &&
        actual.email === expected.email &&
        actual.emailVerified === expected.emailVerified &&
        actual.status === expected.status,
    );
    await ensureSeedRows(
      "demo school memberships",
      membershipRows,
      (data) => tx.schoolMembership.createMany({ data, skipDuplicates: true }),
      (ids) => tx.schoolMembership.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.userId === expected.userId &&
        actual.schoolLoginId === expected.schoolLoginId &&
        actual.status === expected.status,
    );
    await ensureSeedRows(
      "demo membership roles",
      roleRows,
      (data) => tx.membershipRole.createMany({ data, skipDuplicates: true }),
      (ids) => tx.membershipRole.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.membershipId === expected.membershipId &&
        actual.role === expected.role,
    );
  });
}
