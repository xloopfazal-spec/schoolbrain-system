import type { PrismaClient } from "../../src/generated/prisma/client";
import { nonTeachingStaff, staffEmployeeCode, teachers, supportEmployeeCode, teacherLoginId, id } from "./demo-data";
import { ensureSeedRows } from "./seed-utils";

export async function seedStaff(prisma: PrismaClient, schoolId: string): Promise<void> {
  const teacherRows = teachers.map((teacher, offset) => {
    const index = offset + 1;
    const employeeCode = staffEmployeeCode(index);
    const loginId = teacherLoginId(index);
    return {
      id: id.staff(employeeCode),
      schoolId,
      membershipId: id.membership(schoolId, loginId),
      employeeCode,
      fullName: `${teacher.firstName} ${teacher.lastName}`,
      contactEmail: `${loginId.toLowerCase()}@schoolbrain.example.com`,
      phone: `+92-000-${String(index).padStart(7, "0")}`,
      address: "Fictional Staff Quarter, Karachi",
      dateOfBirth: new Date(Date.UTC(1980 + (offset % 12), 1, 15)),
      joiningDate: new Date(Date.UTC(2016 + (offset % 9), 7, 1)),
      employmentType: "FULL_TIME" as const,
      department: "Teaching",
      designation: "Teacher",
      status: "ACTIVE" as const,
      profileImageRef: null,
    };
  });
  const supportRows = nonTeachingStaff.map((person, offset) => {
    const index = offset + 1;
    const employeeCode = supportEmployeeCode(index);
    return {
      id: id.staff(employeeCode),
      schoolId,
      membershipId: null,
      employeeCode,
      fullName: person.name,
      contactEmail: `support.${String(index).padStart(3, "0")}@schoolbrain.example.com`,
      phone: `+92-000-${String(index + 200).padStart(7, "0")}`,
      address: "Fictional Staff Quarter, Karachi",
      dateOfBirth: new Date(Date.UTC(1984 + offset, 5, 12)),
      joiningDate: new Date(Date.UTC(2020 + (offset % 4), 2, 1)),
      employmentType: "FULL_TIME" as const,
      department: person.department,
      designation: person.designation,
      status: "ACTIVE" as const,
      profileImageRef: null,
    };
  });
  const rows = [...teacherRows, ...supportRows];

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo staff profiles",
      rows,
      (data) => tx.staff.createMany({ data, skipDuplicates: true }),
      (ids) => tx.staff.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.membershipId === expected.membershipId &&
        actual.employeeCode === expected.employeeCode &&
        actual.fullName === expected.fullName &&
        actual.contactEmail === expected.contactEmail &&
        actual.phone === expected.phone &&
        actual.designation === expected.designation &&
        actual.department === expected.department &&
        actual.status === expected.status,
    );
  });
}
