import { Navigate } from 'react-router-dom';
import { useAuth } from '../stores/app';
import { PageHeader } from '../components/ui';
import OrganizationRegistrationRequests from '../features/OrganizationRegistrationRequests';

export default function RegistrationRequests() {
  const user = useAuth(s => s.user);

  if (user.role !== 'SUPER_ADMIN') {
    return <Navigate to="/app" replace />;
  }

  return (
    <>
      <PageHeader
        eyebrow="PLATFORM ADMINISTRATION"
        title="Registration Requests"
        description="Review and manage new organization workspace applications."
      />
      <OrganizationRegistrationRequests />
    </>
  );
}
