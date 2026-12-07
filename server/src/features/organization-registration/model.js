import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  organizationName: { type: String, trim: true, required: true, maxlength: 120 },
  slug: { type: String, trim: true, lowercase: true, required: true, maxlength: 50 },
  organizationEmail: { type: String, trim: true, lowercase: true, required: true, maxlength: 254 },
  website: { type: String, trim: true, default: '', maxlength: 300 },
  description: { type: String, trim: true, default: '', maxlength: 2000 },
  adminName: { type: String, trim: true, required: true, maxlength: 100 },
  adminEmail: { type: String, trim: true, lowercase: true, required: true, maxlength: 254 },
  status: {
    type: String,
    enum: ['PENDING', 'APPROVING', 'APPROVED', 'REJECTED'],
    default: 'PENDING',
    required: true
  },
  decisionNote: { type: String, trim: true, default: '', maxlength: 2000 },
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  decidedAt: Date,
  approvalStartedAt: Date
}, {
  timestamps: true,
  strict: 'throw',
  versionKey: false,
  collection: 'organizationregistrationrequests'
});

schema.index({ status: 1, createdAt: -1 });
schema.index(
  { adminEmail: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['PENDING', 'APPROVING'] } } }
);

export const OrganizationRegistrationRequest =
  mongoose.models.OrganizationRegistrationRequest ||
  mongoose.model('OrganizationRegistrationRequest', schema);
