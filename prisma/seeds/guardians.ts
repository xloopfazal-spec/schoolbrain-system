import type { PrismaClient } from "../../src/generated/prisma/client";
import { guardians, id, primaryGuardianIndex, students } from "./demo-data";
import { ensureSeedRows } from "./seed-utils";

export async function seedGuardians(prisma: PrismaClient, schoolId: string): Promise<void> {
  const guardianRows = guardians.map((guardian) => ({
    id: id.guardian(guardian.loginId),
    schoolId,
    membershipId: id.membership(schoolId, guardian.loginId),
    fullName: guardian.name,
    phone: guardian.phone,
    email: guardian.email,
    occupation: guardian.index % 3 === 0 ? "Small business owner" : guardian.index % 3 === 1 ? "Teacher" : "Engineer",
    address: "Fictional family address, Karachi",
    emergencyPhone: guardian.phone,
    emergencyRelation: "Fictional family contact",
    isActive: true,
  }));

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo guardians",
      guardianRows,
      (data) => tx.guardian.createMany({ data, skipDuplicates: true }),
      (ids) => tx.guardian.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.membershipId === expected.membershipId &&
        actual.fullName === expected.fullName &&
        actual.phone === expected.phone &&
        actual.email === expected.email &&
        actual.occupation === expected.occupation &&
        actual.address === expected.address &&
        actual.emergencyPhone === expected.emergencyPhone &&
        actual.emergencyRelation === expected.emergencyRelation &&
        actual.isActive === expected.isActive,
    );
  });

  const primaryRows = students.map((student) => {
    const guardian = guardians[primaryGuardianIndex(student.index)];
    const hasPortalAccess = student.index % 4 !== 0;
    return {
      id: id.guardianLink(id.student(student.admissionNumber), id.guardian(guardian.loginId), "primary"),
      schoolId,
      studentId: id.student(student.admissionNumber),
      guardianId: id.guardian(guardian.loginId),
      relationship: (student.index % 3 === 0 ? "FATHER" : student.index % 3 === 1 ? "MOTHER" : "LEGAL_GUARDIAN") as "FATHER" | "MOTHER" | "LEGAL_GUARDIAN",
      isPrimary: true,
      isEmergencyContact: student.index % 6 === 0,
      hasPortalAccess,
      canReceiveNotifications: hasPortalAccess && student.index % 3 !== 0,
      canViewAcademic: hasPortalAccess && student.index % 5 !== 0,
      canViewFinancial: hasPortalAccess && student.index % 10 === 0,
    };
  });

  const secondaryRows = Array.from({ length: 20 }, (_, index) => {
    const student = students[80 + index];
    const guardian = guardians[index];
    const hasPortalAccess = index < 10;
    return {
      id: id.guardianLink(id.student(student.admissionNumber), id.guardian(guardian.loginId), "secondary"),
      schoolId,
      studentId: id.student(student.admissionNumber),
      guardianId: id.guardian(guardian.loginId),
      relationship: index < 10 ? ("OTHER" as const) : ("LEGAL_GUARDIAN" as const),
      isPrimary: false,
      isEmergencyContact: index >= 10,
      hasPortalAccess,
      canReceiveNotifications: hasPortalAccess && index % 2 === 0,
      canViewAcademic: hasPortalAccess,
      canViewFinancial: hasPortalAccess && index < 3,
    };
  });

  const linkRows = [...primaryRows, ...secondaryRows];
  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo guardian-student relationships",
      linkRows,
      (data) => tx.studentGuardian.createMany({ data, skipDuplicates: true }),
      (ids) => tx.studentGuardian.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.studentId === expected.studentId &&
        actual.guardianId === expected.guardianId &&
        actual.relationship === expected.relationship &&
        actual.isPrimary === expected.isPrimary &&
        actual.isEmergencyContact === expected.isEmergencyContact &&
        actual.hasPortalAccess === expected.hasPortalAccess &&
        actual.canReceiveNotifications === expected.canReceiveNotifications &&
        actual.canViewAcademic === expected.canViewAcademic &&
        actual.canViewFinancial === expected.canViewFinancial,
    );
  });
}
