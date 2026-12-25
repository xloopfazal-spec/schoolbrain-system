import type { Prisma } from "../../src/generated/prisma/client";

export const developmentSchool = {
  name: "SchoolBrain Model School",
  code: "SBMS-001",
  email: "office@schoolbrain-model.example.com",
  phone: "+92-21-5550-0100",
  address: "100 Example Education Avenue",
  city: "Karachi",
  country: "Pakistan",
  currency: "PKR",
  timeZone: "Asia/Karachi",
  isActive: true,
} satisfies Prisma.SchoolCreateInput;
