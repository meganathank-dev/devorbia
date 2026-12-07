import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  UsersRound,
  Clock3,
  CheckCircle2,
  XCircle,
  RefreshCw,
  ExternalLink,
  Mail,
  CalendarDays,
  Search,
  Globe2,
  FileText,
  Inbox
} from 'lucide-react';
import { read, send, errorMessage } from '../api/client';
import { Button, Loading, ErrorBox, Badge } from '../components/ui';
import { date } from '../utils/format';

export default function OrganizationRegistrationRequests() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await read('/organization-registration', {
        page: 1,
        limit: 100
      });
      setData(result);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(request, decision) {
    if (decision === 'approve' && !window.confirm(
      `Approve ${request.organizationName} and create its organization administrator account?`
    )) return;

    let decisionNote = '';
    if (decision === 'reject') {
      const note = window.prompt('Optional reason for rejecting this request:');
      if (note === null) return;
      decisionNote = note.trim();
    }

    setBusyId(request._id);
    setError(null);
    try {
      await send(
        'post',
        `/organization-registration/${request._id}/${decision}`,
        decision === 'reject' ? { decisionNote } : {}
      );
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  const requests = data?.items || [];
  const counts = useMemo(() => ({
    all: data?.total ?? requests.length,
    pending: requests.filter(item => item.status === 'PENDING').length,
    approved: requests.filter(item => item.status === 'APPROVED').length,
    rejected: requests.filter(item => item.status === 'REJECTED').length
  }), [data, requests]);

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();
    return requests.filter(request => {
      const matchesFilter = filter === 'ALL' || request.status === filter;
      const searchable = [
        request.organizationName,
        request.organizationEmail,
        request.adminName,
        request.adminEmail,
        request.description
      ].filter(Boolean).join(' ').toLowerCase();
      return matchesFilter && (!term || searchable.includes(term));
    });
  }, [requests, filter, search]);

  const filters = [
    { value: 'ALL', label: 'All requests', count: counts.all },
    { value: 'PENDING', label: 'Pending', count: counts.pending },
    { value: 'APPROVED', label: 'Approved', count: counts.approved },
    { value: 'REJECTED', label: 'Rejected', count: counts.rejected }
  ];

  return (
    <div className="registration-page">
      <div className="registration-overview">
        <div className="registration-overview-heading">
          <div>
            <span className="registration-section-label">APPLICATION OVERVIEW</span>
            <h2>Request summary</h2>
            <p>Monitor organization applications and their review status.</p>
          </div>
          <div className="registration-overview-icon">
            <Building2 size={21} />
          </div>
        </div>

        <div className="registration-stats">
          <div className="registration-stat">
            <div className="registration-stat-icon total"><Building2 size={18} /></div>
            <div>
              <span>Total requests</span>
              <strong>{counts.all}</strong>
              <small>Applications received</small>
            </div>
          </div>
          <div className="registration-stat">
            <div className="registration-stat-icon pending"><Clock3 size={18} /></div>
            <div>
              <span>Pending review</span>
              <strong>{counts.pending}</strong>
              <small>Awaiting a decision</small>
            </div>
          </div>
          <div className="registration-stat">
            <div className="registration-stat-icon approved"><CheckCircle2 size={18} /></div>
            <div>
              <span>Approved</span>
              <strong>{counts.approved}</strong>
              <small>Successfully accepted</small>
            </div>
          </div>
          <div className="registration-stat">
            <div className="registration-stat-icon rejected"><XCircle size={18} /></div>
            <div>
              <span>Rejected</span>
              <strong>{counts.rejected}</strong>
              <small>Not accepted</small>
            </div>
          </div>
        </div>
      </div>

      <section className="registration-list-panel">
        <div className="registration-list-heading">
          <div>
            <span className="registration-section-label">APPLICATION MANAGEMENT</span>
            <h2>Organization applications</h2>
            <p>Review applicant information and take the appropriate action.</p>
          </div>
          <Button type="button" variant="subtle" onClick={load} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </Button>
        </div>

        <ErrorBox error={error} />

        <div className="registration-controls">
          <div className="registration-filters">
            {filters.map(item => (
              <button
                type="button"
                key={item.value}
                className={`registration-filter ${filter === item.value ? 'selected' : ''}`}
                onClick={() => setFilter(item.value)}
              >
                {item.label}
                <span>{item.count}</span>
              </button>
            ))}
          </div>

          <label className="registration-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search organizations or contacts..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </label>
        </div>

        {loading ? (
          <Loading />
        ) : filteredRequests.length ? (
          <div className="registration-card-list">
            {filteredRequests.map(request => (
              <article className="registration-request-card" key={request._id}>
                <div className="registration-card-main">
                  <div className="registration-org-icon">
                    <Building2 size={21} />
                  </div>
                  <div className="registration-org-info">
                    <div className="registration-org-title">
                      <h3>{request.organizationName}</h3>
                      <Badge value={request.status} />
                    </div>
                    <a className="registration-email" href={`mailto:${request.organizationEmail}`}>
                      <Mail size={14} /> {request.organizationEmail}
                    </a>
                    {request.description && (
                      <p className="registration-description">{request.description}</p>
                    )}
                    {request.website && (
                      <a
                        className="registration-website"
                        href={request.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Globe2 size={14} /> Visit website <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>

                <div className="registration-card-details">
                  <div className="registration-detail">
                    <span><UsersRound size={14} /> ADMINISTRATOR</span>
                    <strong>{request.adminName}</strong>
                    <a href={`mailto:${request.adminEmail}`}>{request.adminEmail}</a>
                  </div>
                  <div className="registration-detail">
                    <span><CalendarDays size={14} /> SUBMITTED ON</span>
                    <strong>{date(request.createdAt)}</strong>
                  </div>
                </div>

                <div className="registration-card-actions">
                  {request.status === 'PENDING' ? (
                    <>
                      <Button
                        type="button"
                        busy={busyId === request._id}
                        disabled={Boolean(busyId)}
                        onClick={() => decide(request, 'approve')}
                      >
                        <CheckCircle2 size={15} /> Approve
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        disabled={Boolean(busyId)}
                        onClick={() => decide(request, 'reject')}
                      >
                        <XCircle size={15} /> Reject
                      </Button>
                    </>
                  ) : (
                    <span className="registration-reviewed">
                      <FileText size={15} /> Reviewed
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="registration-empty">
            <div className="registration-empty-icon"><Inbox size={25} /></div>
            <h3>{search || filter !== 'ALL' ? 'No matching applications' : 'No registration requests yet'}</h3>
            <p>
              {search || filter !== 'ALL'
                ? 'Try changing your search or selected status filter.'
                : 'New organization applications will appear here when submitted.'}
            </p>
            {(search || filter !== 'ALL') && (
              <button
                type="button"
                className="registration-clear-filter"
                onClick={() => { setSearch(''); setFilter('ALL'); }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {!loading && filteredRequests.length > 0 && (
          <div className="registration-list-footer">
            Showing {filteredRequests.length} of {requests.length} loaded applications
          </div>
        )}
      </section>
    </div>
  );
}