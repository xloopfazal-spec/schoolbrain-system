import { z } from "zod";

export const schoolSettingsSchema = z.object({
  name: z.string().trim().min(1, "School name is required.").max(120),
  code: z.string().trim().toUpperCase().min(3, "Use at least 3 characters.").max(40).regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, hyphens or underscores."),
  email: z.union([z.literal(""), z.string().trim().max(254).pipe(z.email())]).transform((value) => value || null),
  phone: z.string().trim().max(50).transform((value) => value || null),
  address: z.string().trim().max(300).transform((value) => value || null),
  city: z.string().trim().max(120).transform((value) => value || null),
  country: z.string().trim().min(1, "Country is required.").max(120),
  timeZone: z.string().trim().min(1).max(100).refine((value) => { try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; } }, "Enter a valid time zone."),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a three-letter currency code."),
});
