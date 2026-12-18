import { z } from "zod";
import { cleanEmail, cleanName, EMAIL_MAX, isValidEmail, NAME_MAX, NAME_MIN, nameProblem } from "@/lib/profile";

/** Name and email rules shared by PATCH /api/me and POST /api/me/kyc. */
export const profileFields = {
  fullName: z
    .string()
    .max(NAME_MAX * 4)
    .transform(cleanName)
    .refine((v) => nameProblem(v) !== "length", `must be ${NAME_MIN}–${NAME_MAX} characters`)
    .refine((v) => nameProblem(v) !== "chars", "letters, spaces, dots and hyphens only"),
  email: z
    .string()
    .max(EMAIL_MAX * 2)
    .transform(cleanEmail)
    .refine(isValidEmail, "invalid email")
    .optional(),
};
