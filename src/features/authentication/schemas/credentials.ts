import { z } from "zod";

// Count Unicode code points; preserve every character supplied by the user.
export const newPasswordSchema = z.string().refine(
  (password) => {
    const length = Array.from(password).length;
    return length >= 15 && length <= 256;
  },
  { message: "Password must contain between 15 and 256 characters." },
);

const identifier = z.string().trim().min(1).max(100).transform((value) => value.toUpperCase());

// Login accepts existing passwords regardless of creation policy; it never trims them.
export const loginCredentialsSchema = z.object({
  schoolCode: identifier,
  userId: identifier,
  password: z.string().min(1).max(1024),
});
