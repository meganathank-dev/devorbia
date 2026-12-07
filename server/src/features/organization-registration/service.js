import { OrganizationRegistrationRequest } from './model.js';
import { Organization, User } from '../../models/index.js';
import { transaction } from '../../config/database.js';
import { AppError, assert } from '../../utils/errors.js';
import * as platform from '../../services/platform.js';
import { registrationMail } from './registration-mail.js';

function slugBase(value) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42) || 'organization';
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function submitRegistration(data) {
  assert(
    !(await User.exists({ email: data.adminEmail })),
    409,
    'An account with this administrator email already exists.'
  );

  try {
    return await transaction(async session => {
      const request = new OrganizationRegistrationRequest({
        ...data,
        slug: 'pending'
      });

      request.slug = `${slugBase(data.organizationName)}-${String(request._id).slice(-6)}`;

      await request.save({ session });
      await registrationMail.submitted(request, session);

      return {
        message: 'Your organization registration request has been submitted.',
        requestId: String(request._id)
      };
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(
        409,
        'A pending registration request already exists for this administrator email.'
      );
    }
    throw error;
  }
}

export async function listRegistrationRequests(ctx, query) {
  assert(ctx.role === 'SUPER_ADMIN', 403, 'Platform access required.');

  const where = {};

  if (query.status) where.status = query.status;

  if (query.q) {
    const expression = new RegExp(escapeRegex(query.q), 'i');
    where.$or = [
      { organizationName: expression },
      { organizationEmail: expression },
      { adminName: expression },
      { adminEmail: expression }
    ];
  }

  const [items, total] = await Promise.all([
    OrganizationRegistrationRequest.find(where)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    OrganizationRegistrationRequest.countDocuments(where)
  ]);

  return {
    items,
    total,
    page: query.page,
    limit: query.limit,
    pages: Math.ceil(total / query.limit)
  };
}

async function recoverInterruptedApproval(request) {
  const organization = await Organization.findOne({
    slug: request.slug
  }).lean();

  if (!organization) return null;

  const admin = await User.findOne({
    _id: organization.adminUserId,
    email: request.adminEmail,
    organizationId: organization._id,
    role: 'ORGANIZATION_ADMIN'
  }).lean();

  assert(
    admin,
    409,
    'The organization slug is already in use. Please contact the platform administrator.'
  );

  return organization;
}

export async function approveRegistration(ctx, requestId) {
  assert(ctx.role === 'SUPER_ADMIN', 403, 'Platform access required.');

  let request = await OrganizationRegistrationRequest.findById(requestId);
  assert(request, 404, 'This registration request is unavailable.');

  if (request.status === 'APPROVED') {
    return {
      message: 'This request has already been approved.',
      organizationId: String(request.organizationId)
    };
  }

  if (request.status === 'APPROVING') {
    const isStale = request.approvalStartedAt &&
      Date.now() - new Date(request.approvalStartedAt).getTime() > 120000;

    assert(isStale, 409, 'This request is already being approved. Please refresh later.');

    const recovered = await recoverInterruptedApproval(request);

    if (recovered) {
      request.status = 'APPROVED';
      request.organizationId = recovered._id;
      request.decidedBy = ctx.userId;
      request.decidedAt = new Date();
      request.approvalStartedAt = null;
      await request.save();

      await registrationMail.approved(request).catch(error => {
        console.error('organization_registration_approval_email_queue_failed', error.message);
      });

      return {
        message: 'The previous approval was recovered successfully.',
        organizationId: String(recovered._id)
      };
    }

    await OrganizationRegistrationRequest.updateOne(
      { _id: request._id, status: 'APPROVING' },
      {
        $set: { status: 'PENDING' },
        $unset: { approvalStartedAt: 1, decidedBy: 1 }
      }
    );

    request = await OrganizationRegistrationRequest.findById(requestId);
  }

  assert(request?.status === 'PENDING', 409, 'Only pending requests can be approved.');

  assert(
    !(await User.exists({ email: request.adminEmail })),
    409,
    'An account with this administrator email already exists. Resolve that account before approval.'
  );

  const claimed = await OrganizationRegistrationRequest.findOneAndUpdate(
    { _id: request._id, status: 'PENDING' },
    {
      $set: {
        status: 'APPROVING',
        approvalStartedAt: new Date(),
        decidedBy: ctx.userId
      }
    },
    { new: true }
  );

  assert(claimed, 409, 'This request has already changed. Refresh the request list.');

  try {
    const organization = await platform.createOrganization(ctx, {
      name: claimed.organizationName,
      slug: claimed.slug,
      email: claimed.organizationEmail,
      website: claimed.website,
      description: claimed.description,
      adminName: claimed.adminName,
      adminEmail: claimed.adminEmail
    });

    claimed.status = 'APPROVED';
    claimed.organizationId = organization._id;
    claimed.decidedBy = ctx.userId;
    claimed.decidedAt = new Date();
    claimed.approvalStartedAt = null;

    await claimed.save();

    await registrationMail.approved(claimed).catch(error => {
      console.error('organization_registration_approval_email_queue_failed', error.message);
    });

    return {
      message: 'Organization created and administrator invitation queued.',
      organizationId: String(organization._id)
    };
  } catch (error) {
    try {
      const recovered = await recoverInterruptedApproval(claimed);

      if (recovered) {
        const result = await OrganizationRegistrationRequest.updateOne(
          { _id: claimed._id, status: 'APPROVING' },
          {
            $set: {
              status: 'APPROVED',
              organizationId: recovered._id,
              decidedBy: ctx.userId,
              decidedAt: new Date()
            },
            $unset: { approvalStartedAt: 1 }
          }
        );

        if (result.modifiedCount === 1) {
          await registrationMail.approved(claimed).catch(mailError => {
            console.error('organization_registration_approval_email_queue_failed', mailError.message);
          });

          return {
            message: 'Organization created and approval status recovered successfully.',
            organizationId: String(recovered._id)
          };
        }
      } else {
        await OrganizationRegistrationRequest.updateOne(
          { _id: claimed._id, status: 'APPROVING' },
          {
            $set: { status: 'PENDING' },
            $unset: { approvalStartedAt: 1, decidedBy: 1 }
          }
        );
      }
    } catch (recoveryError) {
      console.error('organization_registration_approval_recovery_failed', recoveryError.message);
    }

    throw error;
  }
}

export async function rejectRegistration(ctx, requestId, decisionNote = '') {
  assert(ctx.role === 'SUPER_ADMIN', 403, 'Platform access required.');

  const request = await OrganizationRegistrationRequest.findOneAndUpdate(
    { _id: requestId, status: 'PENDING' },
    {
      $set: {
        status: 'REJECTED',
        decisionNote,
        decidedBy: ctx.userId,
        decidedAt: new Date()
      }
    },
    { new: true }
  );

  assert(request, 409, 'Only pending requests can be rejected. Refresh the request list.');

  await registrationMail.rejected(request).catch(error => {
    console.error('organization_registration_rejection_email_queue_failed', error.message);
  });

  return {
    message: 'Registration request rejected. Applicant notification queued.'
  };
}
