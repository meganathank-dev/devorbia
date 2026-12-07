import { env } from '../../config/env.js';
import { identity } from '../../repositories/identity.js';
import { encrypt } from '../../utils/security.js';
import {
  adminNotification,
  applicantAcknowledgement,
  approvalNotice,
  rejectionNotice
} from './email-templates.js';

async function queue(to, subject, message, eventKey, session) {
  await identity.enqueue({
    to,
    subject,
    encryptedBody: encrypt(message, env.APP_SECRET),
    eventKey
  }, session);
}

export const registrationMail = {
  async submitted(request, session) {
    const id = String(request._id);

    await queue(
      env.SUPER_ADMIN_EMAIL,
      `New organization registration: ${request.organizationName}`,
      adminNotification(request),
      `ORG_REGISTRATION:ADMIN:${id}`,
      session
    );

    await queue(
      request.adminEmail,
      'We received your DevOrbia organization request',
      applicantAcknowledgement(request),
      `ORG_REGISTRATION:ACK:${id}`,
      session
    );
  },

  approved(request) {
    return queue(
      request.adminEmail,
      `Your DevOrbia request was approved: ${request.organizationName}`,
      approvalNotice(request),
      `ORG_REGISTRATION:APPROVED:${request._id}`
    );
  },

  rejected(request) {
    return queue(
      request.adminEmail,
      `Update on your DevOrbia request: ${request.organizationName}`,
      rejectionNotice(request),
      `ORG_REGISTRATION:REJECTED:${request._id}`
    );
  }
};
