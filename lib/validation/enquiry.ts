import { z } from "zod";

export const enquirySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must contain at least 2 characters")
    .max(100),

  email: z.string().trim().email("Please enter a valid email address").max(254),

  company: z.string().trim().max(100).optional().or(z.literal("")),

  subject: z.string().trim().min(3, "Subject is too short").max(160),

  message: z
    .string()
    .trim()
    .min(10, "Message must contain at least 10 characters")
    .max(3000),
});

export type EnquiryInput = z.infer<typeof enquirySchema>;
