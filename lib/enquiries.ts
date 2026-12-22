import { z } from "zod";

export const ENQUIRY_STATUSES = [
  "PENDING",
  "IN_PROGRESS",
  "REPLIED",
  "RESOLVED",
  "CLOSED",
] as const;

export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const enquiryStatusUpdateSchema = z.object({
  status: z.enum(ENQUIRY_STATUSES),
});

export const enquiryReplySchema = z.object({
  reply: z.string().trim().min(1, "Reply message cannot be empty").max(5000, "Reply is too long"),
  status: z.enum(ENQUIRY_STATUSES).optional(),
});

export function extractOrderNumber(text: string): string | null {
  const match = text.match(/\bORD-\d+\b/i);
  return match ? match[0].toUpperCase() : null;
}

export function isReturnEnquiry(subject: string, message: string): boolean {
  return /\breturn\b|\brefund\b|\breplace(ment)?\b/i.test(`${subject} ${message}`);
}
