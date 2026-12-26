import type { PrismaClient } from "../../src/generated/prisma/client";
import { id, students } from "./demo-data";
import { ensureSeedRows, sameDate } from "./seed-utils";

export async function seedStudents(prisma: PrismaClient, schoolId: string): Promise<void> {
  const rows = students.map((student) => ({
    id: id.student(student.admissionNumber),
    schoolId,
    membershipId: id.membership(schoolId, student.loginId),
    admissionNumber: student.admissionNumber,
    fullName: student.name,
    dateOfBirth: student.dateOfBirth,
    gender: student.index % 2 === 0 ? "FEMALE" : "MALE",
    admissionDate: student.admissionDate,
    contactEmail: null,
    phone: null,
    address: "Fictional family address, Karachi",
    profileImageRef: null,
    status: "ACTIVE" as const,
  }));

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo students",
      rows,
      (data) => tx.student.createMany({ data, skipDuplicates: true }),
      (ids) => tx.student.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.membershipId === expected.membershipId &&
        actual.admissionNumber === expected.admissionNumber &&
        actual.fullName === expected.fullName &&
        sameDate(actual.dateOfBirth, expected.dateOfBirth) &&
        actual.gender === expected.gender &&
        sameDate(actual.admissionDate, expected.admissionDate) &&
        actual.contactEmail === expected.contactEmail &&
        actual.phone === expected.phone &&
        actual.address === expected.address &&
        actual.status === expected.status,
    );
  });
}
