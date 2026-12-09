import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Layers3, ShieldCheck } from 'lucide-react';
import { send, errorMessage } from '../api/client';
import { Button, Field, ErrorBox } from '../components/ui';

const initialForm = {
  organizationName: '',
  organizationEmail: '',
  website: '',
  description: '',
  adminName: '',
  adminEmail: ''
};

export default function OrganizationRegistration() {
  const [form, setForm] = useState(initialForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState(null);

  function update(event) {
    setForm(current => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      const result = await send('post', '/organization-registration', form);
      setMessage(result.message || 'Your registration request has been submitted.');
      setForm(initialForm);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page auth-registration-page">
      <aside className="auth-brand">
        <Link className="brand" to="/login">
          <img src="/favicon.svg" alt="" />
          DevOrbia
        </Link>
        <div className="auth-pitch">
          <span className="eyebrow">START WITH DEVORBIA</span>
          <h1>Bring your organization together.</h1>
          <p>
            Submit your organization details to request a dedicated DevOrbia workspace.
            Our team will review your request and notify you by email.
          </p>
          <div className="auth-illustration">
            <div>
              <Layers3 size={24} />
              <strong>One connected workspace</strong>
              <span>People, projects and delivery</span>
            </div>
          </div>
        </div>
        <small>Development management, with people at the center.</small>
      </aside>

      <main className="auth-main">
        <div className="auth-card auth-registration-card">
          <div className="eyebrow">ORGANIZATION REGISTRATION</div>
          <h2>Request a workspace.</h2>
          <p>Provide your organization and administrator details.</p>

          {message ? (
            <div role="status" className="success-box">
              <strong>Request received</strong>
              <p>{message}</p>
              <p>We will contact the administrator by email after reviewing the request.</p>
              <Link to="/login">Return to login <ArrowRight size={15} /></Link>
            </div>
          ) : (
            <form className="auth-registration-form" onSubmit={submit}>
              <ErrorBox error={error} />

              <Field label="Organization name">
                <input name="organizationName" placeholder="e.g. Acme Technologies" value={form.organizationName} onChange={update} required minLength={2} maxLength={120} autoComplete="organization" />
              </Field>

              <Field label="Organization email">
                <input type="email" name="organizationEmail" placeholder="contact@example.com" value={form.organizationEmail} onChange={update} required maxLength={254} autoComplete="email" />
              </Field>

              <Field label="Website" hint="Optional. Include https:// or http://">
                <input type="url" name="website" value={form.website} onChange={update} maxLength={300} placeholder="https://example.com" />
              </Field>

              <Field label={<>Organization description <small className="field-optional">(Optional)</small></>}>
                <textarea name="description" placeholder="Briefly describe your organization and its work..." value={form.description} onChange={update} rows={3} maxLength={2000} />
              </Field>

              <div className="eyebrow registration-section-label">ADMINISTRATOR DETAILS</div>

              <Field label="Administrator name">
                <input name="adminName" placeholder="Enter the administrator's full name" value={form.adminName} onChange={update} required minLength={2} maxLength={100} autoComplete="name" />
              </Field>

              <Field label="Administrator email">
                <input type="email" name="adminEmail" placeholder="admin@example.com" value={form.adminEmail} onChange={update} required maxLength={254} autoComplete="email" />
              </Field>

              <Button type="submit" busy={busy}>
                Submit registration request <ArrowRight size={16} />
              </Button>

              <p className="auth-switch registration-signin">
                <Link to="/login">Sign in</Link>
              </p>
            </form>
          )}<div className="auth-note"><ShieldCheck size={18} /><span>Access is by invitation. Contact your organization administrator for an account.</span></div>
        </div>
      </main>
    </div>
  );
}
