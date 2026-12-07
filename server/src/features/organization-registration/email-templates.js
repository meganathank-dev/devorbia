export function adminNotification(request) {
  return [
    'A new organization registration request has been submitted to DevOrbia.',
    '',
    `Organization: ${request.organizationName}`,
    `Contact email: ${request.organizationEmail}`,
    `Website: ${request.website || 'Not provided'}`,
    `Administrator: ${request.adminName}`,
    `Administrator email: ${request.adminEmail}`,
    '',
    'Description:',
    request.description || 'Not provided',
    '',
    'Please review this request from the Super Admin dashboard.'
  ].join('\n');
}

export function applicantAcknowledgement(request) {
  return [
    `Hello ${request.adminName},`,
    '',
    `Your registration request for ${request.organizationName} has been received.`,
    '',
    'The DevOrbia team will review your request. You will receive another email when a decision is made.',
    '',
    'Thank you,',
    'DevOrbia Team'
  ].join('\n');
}

export function approvalNotice(request) {
  return [
    `Hello ${request.adminName},`,
    '',
    `Your registration request for ${request.organizationName} has been approved.`,
    '',
    'An invitation to set up your Organization Administrator account has been sent separately.',
    '',
    'Thank you,',
    'DevOrbia Team'
  ].join('\n');
}

export function rejectionNotice(request) {
  return [
    `Hello ${request.adminName},`,
    '',
    `Your registration request for ${request.organizationName} has not been approved.`,
    request.decisionNote ? `Review note: ${request.decisionNote}` : '',
    '',
    'Regards,',
    'DevOrbia Team'
  ].filter(Boolean).join('\n');
}
