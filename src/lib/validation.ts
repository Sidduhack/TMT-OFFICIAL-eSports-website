import { z } from "zod";

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, "Enter your email address")
  .max(180)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Enter a valid email address");

const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long");

const phoneField = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s()]{10,16}$/, "Enter a valid contact number");

const freeFireUidField = z
  .string()
  .trim()
  .regex(/^\d{6,14}$/, "Free Fire UID must be 6–14 digits");

/** Native checkboxes submit "on"; normalise that to a real boolean. */
const checkboxField = z.preprocess((value) => value === "on" || value === "true" || value === true, z.boolean());

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(80),
  email: emailField,
  password: passwordField,
  phone: phoneField,
  freeFireName: z.string().trim().min(2, "Enter your in-game name").max(32),
  freeFireUid: freeFireUidField,
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Enter your password").max(128),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(80),
  phone: phoneField.optional().or(z.literal("")),
  freeFireName: z.string().trim().min(2, "Enter your in-game name").max(32),
  freeFireUid: freeFireUidField,
  discordTag: z.string().trim().max(48).optional().or(z.literal("")),
  state: z.string().trim().max(48).optional().or(z.literal("")),
  bio: z.string().trim().max(400).optional().or(z.literal("")),
});

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordField,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const passwordRequestSchema = z.object({ email: emailField });

export const passwordResetSchema = z
  .object({
    token: z.string().min(10, "Reset token is missing"),
    password: passwordField,
    confirmPassword: z.string().min(1),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const tournamentSchema = z.object({
  title: z.string().trim().min(4, "Title is too short").max(120),
  description: z.string().trim().min(10, "Add a short description").max(4000),
  gameMode: z.enum(["solo", "duo", "squad"]),
  mapSelection: z.string().trim().max(80).optional().or(z.literal("")),
  matchDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a match date"),
  matchTime: z.string().regex(/^\d{2}:\d{2}$/, "Choose a match time"),
  registrationDeadline: z.string().min(10, "Choose a registration deadline"),
  entryFee: z.coerce.number().int().min(0, "Entry fee cannot be negative").max(100000),
  prizePool: z.coerce.number().int().min(0).max(10000000),
  maxSlots: z.coerce.number().int().min(1, "At least one slot").max(200),
  status: z.enum([
    "draft",
    "upcoming",
    "registration_open",
    "full",
    "live",
    "completed",
    "cancelled",
  ]),
  rules: z.string().trim().max(8000).optional().or(z.literal("")),
  isFeatured: checkboxField,
});

export const teamSchema = z.object({
  name: z.string().trim().min(3, "Team name is too short").max(40),
  tag: z
    .string()
    .trim()
    .max(6, "Tags are up to 6 characters")
    .regex(/^[A-Za-z0-9]*$/, "Tags use letters and numbers only")
    .optional()
    .or(z.literal("")),
});

export const paymentSchema = z.object({
  reference: z
    .string()
    .trim()
    .min(6, "Enter the UPI / transaction reference")
    .max(64, "Reference is too long")
    .regex(/^[A-Za-z0-9\-_/]+$/, "Use only letters, numbers, - _ /"),
  method: z.enum(["upi", "bank_transfer", "other"]),
});

export const resultSchema = z.object({
  registrationId: z.string().min(8),
  kills: z.coerce.number().int().min(0).max(200),
  placement: z.coerce.number().int().min(1).max(200),
  placementPoints: z.coerce.number().int().min(0).max(500),
});

export const roomSchema = z.object({
  roomCode: z.string().trim().min(3, "Room ID is required").max(64),
  roomPassword: z.string().trim().min(2, "Room password is required").max(64),
  instructions: z.string().trim().max(4000).optional().or(z.literal("")),
  published: checkboxField,
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: emailField,
  subject: z.string().trim().min(3, "Add a subject").max(120),
  message: z.string().trim().min(10, "Tell us a little more").max(3000),
});

export const bannerSchema = z.object({
  title: z.string().trim().min(3).max(120),
  subtitle: z.string().trim().max(240).optional().or(z.literal("")),
  badge: z.string().trim().max(40).optional().or(z.literal("")),
  ctaLabel: z.string().trim().max(40).optional().or(z.literal("")),
  ctaHref: z.string().trim().max(240).optional().or(z.literal("")),
  active: checkboxField,
});

export const youtubeSchema = z.object({
  title: z.string().trim().min(3).max(140),
  youtubeId: z
    .string()
    .trim()
    .min(6)
    .max(200)
    .transform((value) => {
      const match = value.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{6,20})/);
      return match ? match[1] : value;
    }),
});

export const sponsorSchema = z.object({
  name: z.string().trim().min(2).max(80),
  websiteUrl: z.string().trim().max(240).optional().or(z.literal("")),
  tier: z.string().trim().max(40).optional().or(z.literal("")),
});

export type FieldErrors = Record<string, string>;

export function parseForm<T extends z.ZodType>(
  schema: T,
  formData: FormData
): { success: true; data: z.infer<T> } | { success: false; errors: FieldErrors } {
  const raw: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") raw[key] = value;
  }
  const parsed = schema.safeParse(raw);
  if (parsed.success) return { success: true, data: parsed.data };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join(".") || "form";
    if (!errors[path]) errors[path] = issue.message;
  }
  return { success: false, errors };
}

export function parseValues<T extends z.ZodType>(
  schema: T,
  values: unknown
): { success: true; data: z.infer<T> } | { success: false; errors: FieldErrors } {
  const parsed = schema.safeParse(values);
  if (parsed.success) return { success: true, data: parsed.data };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join(".") || "form";
    if (!errors[path]) errors[path] = issue.message;
  }
  return { success: false, errors };
}
