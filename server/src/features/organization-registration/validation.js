import { z } from 'zod';

const email = z.string().trim().email().max(254).transform(v => v.toLowerCase());

const website = z.string().trim().max(300).default('').refine(value => {
  if (!value) return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}, 'Enter a valid website URL.');

export const registrationSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  organizationEmail: email,
  website,
  description: z.string().trim().max(2000).default(''),
  adminName: z.string().trim().min(2).max(100),
  adminEmail: email
}).strict();

export const requestListSchema = z.object({
  q: z.string().trim().max(100).default(''),
  status: z.enum(['PENDING', 'APPROVING', 'APPROVED', 'REJECTED']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
}).strict();

export const rejectionSchema = z.object({
  decisionNote: z.string().trim().max(2000).default('')
}).strict();

export const requestIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
