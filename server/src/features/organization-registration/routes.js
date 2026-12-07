import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { respond } from '../../controllers/respond.js';
import {
  registrationSchema,
  requestListSchema,
  rejectionSchema,
  requestIdSchema
} from './validation.js';
import {
  submitRegistration,
  listRegistrationRequests,
  approveRegistration,
  rejectRegistration
} from './service.js';

export const publicRouter = Router();
export const adminRouter = Router();

publicRouter.post('/', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many registration attempts. Please try again later.'
    }
  }
}), respond(req => submitRegistration(registrationSchema.parse(req.body)), 201));

adminRouter.get('/', respond(req =>
  listRegistrationRequests(req.ctx, requestListSchema.parse(req.query))
));

adminRouter.post('/:id/approve', respond(req =>
  approveRegistration(req.ctx, requestIdSchema.parse(req.params.id))
));

adminRouter.post('/:id/reject', respond(req =>
  rejectRegistration(
    req.ctx,
    requestIdSchema.parse(req.params.id),
    rejectionSchema.parse(req.body).decisionNote
  )
));
