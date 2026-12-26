import { stableId } from "./seed-utils";

export const CURRENT_YEAR = "2026-2027";
export const DEMO_SCHOOL_CODE = "SBMS-001";

export function calendarDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

export const principal = {
  name: "Ahmed Raza",
  email: "ahmed.raza@schoolbrain.example.com",
  loginId: "ADM-001",
};

export const teachers = [
  { firstName: "Ayesha", lastName: "Khan", qualification: "B.Ed., M.A. English", specialization: "English", experienceYears: 8 },
  { firstName: "Hamza", lastName: "Qureshi", qualification: "M.A. English", specialization: "English", experienceYears: 6 },
  { firstName: "Sana", lastName: "Ahmed", qualification: "M.A. Urdu, B.Ed.", specialization: "Urdu", experienceYears: 9 },
  { firstName: "Bilal", lastName: "Sheikh", qualification: "M.A. Urdu", specialization: "Urdu", experienceYears: 5 },
  { firstName: "Hira", lastName: "Malik", qualification: "M.Sc. Mathematics, B.Ed.", specialization: "Mathematics", experienceYears: 7 },
  { firstName: "Usman", lastName: "Siddiqui", qualification: "M.Sc. Mathematics", specialization: "Mathematics", experienceYears: 10 },
  { firstName: "Nida", lastName: "Farooq", qualification: "M.Sc. Biology, B.Ed.", specialization: "Biology and General Science", experienceYears: 6 },
  { firstName: "Zain", lastName: "Hussain", qualification: "M.Sc. Chemistry", specialization: "Chemistry and Mathematics", experienceYears: 8 },
  { firstName: "Maryam", lastName: "Iqbal", qualification: "M.Sc. Physics, B.Ed.", specialization: "Physics and General Science", experienceYears: 9 },
  { firstName: "Danish", lastName: "Raza", qualification: "BS Computer Science", specialization: "Computer Science", experienceYears: 4 },
  { firstName: "Fatima", lastName: "Javed", qualification: "M.A. Islamic Studies", specialization: "Islamic Studies", experienceYears: 11 },
  { firstName: "Omar", lastName: "Akhtar", qualification: "M.A. Pakistan Studies", specialization: "Pakistan Studies", experienceYears: 7 },
] as const;

export const nonTeachingStaff = [
  { name: "Kiran Yousaf", designation: "Accountant", department: "Finance" },
  { name: "Saad Mahmood", designation: "Receptionist", department: "Administration" },
  { name: "Mehwish Ali", designation: "Librarian", department: "Library" },
  { name: "Faisal Nadeem", designation: "Office Administrator", department: "Administration" },
  { name: "Imran Shah", designation: "Maintenance Assistant", department: "Facilities" },
] as const;

const studentFirstNames = [
  "Aariz", "Abeer", "Adeel", "Aiman", "Ali", "Anaya", "Arham", "Asad", "Ayesha", "Daniyal",
  "Eman", "Farhan", "Hania", "Ibrahim", "Iqra", "Junaid", "Laiba", "Mariam", "Musa", "Noor",
] as const;
const studentLastNames = ["Khan", "Raza", "Ahmed", "Malik", "Qureshi", "Sheikh"] as const;
const guardianFirstNames = [
  "Abdul", "Amina", "Arif", "Bushra", "Farooq", "Gul", "Hassan", "Irfan", "Jamil", "Khadija",
  "Latif", "Nusrat", "Parveen", "Rashid", "Samina", "Tariq", "Uzma", "Waqas", "Yasmin", "Zubair",
] as const;
const guardianLastNames = ["Khan", "Ahmed", "Raza", "Hussain", "Iqbal"] as const;

export const students = Array.from({ length: 120 }, (_, index) => {
  const sectionNumber = Math.floor(index / 10);
  const grade = 5 + Math.floor(sectionNumber / 2);
  const sectionName = sectionNumber % 2 === 0 ? "A" : "B";
  const firstName = studentFirstNames[index % studentFirstNames.length];
  const lastName = studentLastNames[Math.floor(index / studentFirstNames.length)];
  const admissionNumber = `SBMS-2026-${String(index + 1).padStart(3, "0")}`;
  return {
    index,
    grade,
    sectionName,
    rollNumber: String((index % 10) + 1),
    admissionNumber,
    loginId: `STU-${String(index + 1).padStart(3, "0")}`,
    name: `${firstName} ${lastName}`,
    dateOfBirth: calendarDate(2016 - (grade - 5), (index % 12) + 1, (index % 26) + 1),
    admissionDate: calendarDate(2026 - (grade - 5), 4, 1),
  };
});

export const guardians = Array.from({ length: 100 }, (_, index) => {
  const firstName = guardianFirstNames[index % guardianFirstNames.length];
  const lastName = guardianLastNames[Math.floor(index / guardianFirstNames.length)];
  return {
    index,
    loginId: `PAR-${String(index + 1).padStart(3, "0")}`,
    name: `${firstName} ${lastName}`,
    email: `family.${String(index + 1).padStart(3, "0")}@schoolbrain.example.com`,
    phone: `+92-000-${String(index + 1).padStart(7, "0")}`,
  };
});

export const classGrades = [5, 6, 7, 8, 9, 10] as const;

export const subjects = [
  { name: "English", code: "ENG", grades: [5, 6, 7, 8, 9, 10], periods: 5, required: true, teacherIds: [1, 2] },
  { name: "Urdu", code: "URD", grades: [5, 6, 7, 8, 9, 10], periods: 4, required: true, teacherIds: [3, 4] },
  { name: "Mathematics", code: "MAT", grades: [5, 6, 7, 8, 9, 10], periods: 5, required: true, teacherIds: [5, 6] },
  { name: "General Science", code: "SCI", grades: [5, 6, 7, 8], periods: 4, required: true, teacherIds: [7, 9] },
  { name: "Computer Science", code: "COMP", grades: [5, 6, 7, 8, 9, 10], periods: 2, required: false, teacherIds: [10] },
  { name: "Islamic Studies", code: "ISL", grades: [5, 6, 7, 8, 9, 10], periods: 2, required: true, teacherIds: [11] },
  { name: "Pakistan Studies", code: "PAK", grades: [9, 10], periods: 2, required: true, teacherIds: [12] },
  { name: "Physics", code: "PHY", grades: [9, 10], periods: 4, required: true, teacherIds: [9] },
  { name: "Chemistry", code: "CHE", grades: [9, 10], periods: 4, required: true, teacherIds: [8] },
  { name: "Biology", code: "BIO", grades: [9, 10], periods: 4, required: true, teacherIds: [7] },
] as const;

export const id = {
  user: (loginId: string) => stableId("user", loginId),
  membership: (schoolId: string, loginId: string) => stableId("membership", `${schoolId}:${loginId}`),
  role: (membershipId: string, role: string) => stableId("membership-role", `${membershipId}:${role}`),
  staff: (employeeCode: string) => stableId("staff", employeeCode),
  teacher: (teacherIndex: number) => stableId("teacher", `TCH-${String(teacherIndex).padStart(3, "0")}`),
  student: (admissionNumber: string) => stableId("student", admissionNumber),
  guardian: (loginId: string) => stableId("guardian", loginId),
  schoolClass: (grade: number) => stableId("school-class", `G${grade}`),
  section: (yearName: string, grade: number, sectionName: string) =>
    stableId("section", `${yearName}:G${grade}:${sectionName}`),
  subject: (code: string) => stableId("subject", code),
  sectionSubject: (yearName: string, grade: number, sectionName: string, subjectCode: string) =>
    stableId("section-subject", `${yearName}:G${grade}:${sectionName}:${subjectCode}`),
  teacherAssignment: (yearName: string, grade: number, sectionName: string, subjectCode: string) =>
    stableId("teacher-assignment", `${yearName}:G${grade}:${sectionName}:${subjectCode}`),
  enrollment: (studentId: string, yearName: string, sectionName: string, statusKey: string) =>
    stableId("enrollment", `${studentId}:${yearName}:${sectionName}:${statusKey}`),
  guardianLink: (studentId: string, guardianId: string, kind: string) =>
    stableId("student-guardian", `${studentId}:${guardianId}:${kind}`),
};

export function teacherLoginId(index: number): string {
  return `TCH-${String(index).padStart(3, "0")}`;
}

export function staffEmployeeCode(index: number): string {
  return `EMP-TCH-${String(index).padStart(3, "0")}`;
}

export function supportEmployeeCode(index: number): string {
  return `EMP-STA-${String(index).padStart(3, "0")}`;
}

export function primaryGuardianIndex(studentIndex: number): number {
  if (studentIndex < 80) return studentIndex;
  return 80 + Math.floor((studentIndex - 80) / 2);
}
