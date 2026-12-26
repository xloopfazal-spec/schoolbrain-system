import type { PrismaClient } from "../../src/generated/prisma/client";
import { id, teachers } from "./demo-data";
import { ensureSeedRows } from "./seed-utils";

export async function seedTeachers(prisma: PrismaClient, schoolId: string): Promise<void> {
  const rows = teachers.map((teacher, offset) => {
    const index = offset + 1;
    const employeeCode = `EMP-TCH-${String(index).padStart(3, "0")}`;
    return {
      id: id.teacher(index),
      schoolId,
      staffId: id.staff(employeeCode),
      qualification: teacher.qualification,
      specialization: teacher.specialization,
      experienceYears: teacher.experienceYears,
      teachingSince: new Date(Date.UTC(2016 + (offset % 9), 7, 1)),
    };
  });

  await prisma.$transaction(async (tx) => {
    await ensureSeedRows(
      "demo teacher profiles",
      rows,
      (data) => tx.teacher.createMany({ data, skipDuplicates: true }),
      (ids) => tx.teacher.findMany({ where: { id: { in: ids } } }),
      (actual, expected) =>
        actual.schoolId === expected.schoolId &&
        actual.staffId === expected.staffId &&
        actual.qualification === expected.qualification &&
        actual.specialization === expected.specialization &&
        actual.experienceYears === expected.experienceYears &&
        actual.teachingSince?.toISOString().slice(0, 10) ===
          expected.teachingSince.toISOString().slice(0, 10),
    );
  });
}
