import { useState } from 'react';
import { jsPDF } from 'jspdf';
import ReactMarkdown from 'react-markdown';
import {
  FileText,
  Download,
  Sparkles,
  Building2,
  FolderKanban,
  Users,
  CheckCircle2,
  Clock3,
  AlertTriangle,
  Ban,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../stores/app';
import { useCollection } from '../hooks/useData';
import { send, errorMessage } from '../api/client';
import {
  PageHeader,
  Panel,
  Button,
  Select,
  Metric,
  Badge,
  ErrorBox,
  Loading,
  Empty
} from '../components/ui';

const number = value => Number(value || 0).toLocaleString('en-IN');

function reportScopeNotes(report) {
  const organization = report.reportType === 'ORGANIZATION';

  return organization
    ? [
        'Organization statistics include all projects in this organization, including archived projects.',
        'Organization task statistics include all organization tasks, including tasks associated with archived projects.',
        'Employee contribution statistics include active employee records only. Contributions from inactive employees may not appear.',
        'The organization report supports up to 500 projects, 3,000 tasks and 500 active employees.',
        'Milestone records are not currently available; milestone analysis is therefore not included.',
        'Workload hours and employee capacity are not measured in this report.'
      ]
    : [
        'Task statistics are calculated from all available task records belonging to the selected project.',
        'The task detail section displays a sample of up to 100 task records; summary statistics use the full available project task set.',
        'Employee contribution statistics include available active employee records only. Contributions from inactive employees may not appear.',
        'Milestone records are not currently available; milestone analysis is therefore not included.',
        'Workload hours and employee capacity are not measured in this report.'
      ];
}

const readable = value =>
  String(value || '')
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, char => char.toUpperCase());

const date = value =>
  value ? new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }) : 'Not specified';

function ReportMetrics({ stats, organization }) {
  const items = organization ? [
    ['Total projects', stats.totalProjects, FolderKanban],
    ['Active projects', stats.activeProjects, Building2],
    ['Completed projects', stats.completedProjects, CheckCircle2],
    ['Delayed projects', stats.delayedProjects, AlertTriangle],
    ['Active employees', stats.activeEmployees, Users],
    ['Total tasks', stats.taskStatistics?.total, FileText],
    ['Completed tasks', stats.taskStatistics?.completed, CheckCircle2],
    ['Overdue tasks', stats.taskStatistics?.overdue, Clock3]
  ] : [
    ['Total tasks', stats.total, FileText],
    ['Completed', stats.completed, CheckCircle2],
    ['Open tasks', stats.open, Clock3],
    ['Overdue', stats.overdue, AlertTriangle],
    ['Blocked', stats.blocked, Ban],
    ['Unassigned', stats.unassigned, Users]
  ];

  return <div className="metric-grid">
    {items.map(([label, value, Icon]) =>
      <Metric key={label} label={label} value={number(value)} icon={Icon} />
    )}
    {!organization && <Metric
      label="Completion"
      value={`${number(stats.completionPercentage)}%`}
      icon={CheckCircle2}
    />}
  </div>;
}

function ReportSection({ title, children }) {
  return <section className="report-section">
    <h3>{title}</h3>
    {children}
  </section>;
}

function ReportContent({ report }) {
  const organization = report.reportType === 'ORGANIZATION';
  const facts = report.facts || {};
  const stats = organization
    ? facts.organizationStatistics || {}
    : facts.taskStatistics || {};
  const taskStats = organization ? stats.taskStatistics || {} : stats;
  const contributors = facts.contributors || [];

  return <>
    <Panel title="AI executive summary" description="Narrative generated from verified workspace records.">
      <div className="report-summary report-markdown"><ReactMarkdown>{report.narrative?.summary || 'No summary was returned.'}</ReactMarkdown></div>
      <div className="report-meta">
        <Badge value={report.reportType} />
        <span>Generated {date(report.generatedAt)}</span>
        <span>Source: {report.provider || 'DevOrbia'}</span>
      </div>
    </Panel>

    <Panel title="Performance overview">
      <ReportMetrics stats={stats} organization={organization} />
      {taskStats.total > 0 && <div className="report-progress">
        <div><strong>Task completion</strong><span>{number(taskStats.completionPercentage)}%</span></div>
        <div className="progress"><span style={{ width: `${Math.min(100, taskStats.completionPercentage || 0)}%` }} /></div>
      </div>}
    </Panel>

    {organization && facts.projects?.length > 0 && <Panel title="Project portfolio">
      <div className="report-table-wrap">
        <table className="report-table">
          <thead><tr>
            <th>Project</th><th>Status</th><th>Priority</th><th>Tasks</th><th>Completed</th><th>Overdue</th>
          </tr></thead>
          <tbody>
            {facts.projects.map(project => <tr key={project.projectId}>
              <td><strong>{project.name}</strong><small>{project.code || ''}</small></td>
              <td><Badge value={project.status} /></td>
              <td>{readable(project.priority)}</td>
              <td>{number(project.taskStatistics?.total)}</td>
              <td>{number(project.taskStatistics?.completed)}</td>
              <td>{number(project.taskStatistics?.overdue)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </Panel>}

    {!organization && report.project && <Panel title="Project information">
      <div className="report-details">
        <div><span>Project</span><strong>{report.project.name}</strong></div>
        <div><span>Project code</span><strong>{report.project.code || 'â€”'}</strong></div>
        <div><span>Status</span><strong>{readable(report.project.status)}</strong></div>
        <div><span>Priority</span><strong>{readable(report.project.priority)}</strong></div>
        <div><span>Start date</span><strong>{date(report.project.startDate)}</strong></div>
        <div><span>Due date</span><strong>{date(report.project.dueDate)}</strong></div>
      </div>
    </Panel>}

    <Panel title="AI findings and recommendations">
      <ReportSection title="Key findings">
        {report.narrative?.highlights?.length
          ? <ul className="report-list">{report.narrative.highlights.map((item, index) => <li key={index} className="report-markdown"><ReactMarkdown>{item}</ReactMarkdown></li>)}</ul>
          : <p>No findings were returned.</p>}
      </ReportSection>
      <ReportSection title="Recommended actions">
        {report.narrative?.recommendations?.length
          ? <ol className="report-list">{report.narrative.recommendations.map((item, index) => <li key={index} className="report-markdown"><ReactMarkdown>{item}</ReactMarkdown></li>)}</ol>
          : <p>No recommendations were returned.</p>}
      </ReportSection>
    </Panel>

    <Panel title="Employee contributions" description="Task assignment and completion counts from available active employee records.">
      {contributors.length ? <div className="report-table-wrap">
        <table className="report-table">
          <thead><tr>
            <th>Employee</th><th>Role</th><th>Assigned</th><th>Completed</th><th>Open</th><th>Overdue</th>
          </tr></thead>
          <tbody>{contributors.map(person => <tr key={person.employeeId}>
            <td><strong>{person.name}</strong></td>
            <td>{readable(person.role)}</td>
            <td>{number(person.assignedTasks)}</td>
            <td>{number(person.completedTasks)}</td>
            <td>{number(person.openTasks)}</td>
            <td>{number(person.overdueTasks)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <Empty title="No contribution data" text="No assigned employee task records were available for this report." />}
    </Panel>

    {!organization && facts.taskDetails?.length > 0 && <Panel title="Task detail sample" description="Up to 100 task records included in the generated report.">
      <div className="report-table-wrap">
        <table className="report-table">
          <thead><tr><th>Task</th><th>Status</th><th>Priority</th><th>Due date</th><th>Blocked</th></tr></thead>
          <tbody>{facts.taskDetails.map((task, index) => <tr key={`${task.title}-${index}`}>
            <td>{task.title}</td>
            <td><Badge value={task.status} /></td>
            <td>{readable(task.priority)}</td>
            <td>{date(task.dueDate)}</td>
            <td>{task.blocked ? 'Yes' : 'No'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </Panel>}

    <Panel title="Report scope and limitations">
      <ul className="report-list">
        {reportScopeNotes(report).map((note, index) => <li key={index}>{note}</li>)}
      </ul>
    </Panel>

    <p className="report-disclaimer">
      This report is read-only. Statistics are calculated from available workspace records.
      AI-generated findings and recommendations are advisory and should be reviewed by the organization.
    </p>
  </>;
}

function downloadReport(report) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 17;
  const maxWidth = pageWidth - margin * 2;
  let y = 20;

  const addPageIfNeeded = height => {
    if (y + height > pageHeight - 18) {
      doc.addPage();
      y = 20;
    }
  };

  const heading = text => {
    addPageIfNeeded(13);
    y += 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(text, margin, y);
    y += 7;
  };

  const paragraph = (text, size = 10) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(String(text || 'â€”'), maxWidth);
    for (const line of lines) {
      addPageIfNeeded(6);
      doc.text(line, margin, y);
      y += 5;
    }
    y += 2;
  };

  const bulletList = items => {
    (items || []).forEach((item, index) => {
      paragraph(`${index + 1}. ${item}`);
    });
  };

  const organization = report.reportType === 'ORGANIZATION';
  const facts = report.facts || {};
  const stats = organization
    ? facts.organizationStatistics || {}
    : facts.taskStatistics || {};
  const taskStats = organization ? stats.taskStatistics || {} : stats;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('DevOrbia', margin, y);
  y += 9;
  doc.setFontSize(16);
  doc.text(organization ? 'Organization Performance Report' : 'Project Performance Report', margin, y);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Generated: ${date(report.generatedAt)} | Source: ${report.provider || 'DevOrbia'}`, margin, y);
  y += 9;

  if (!organization && report.project) {
    paragraph(`Project: ${report.project.name} (${report.project.code || 'No code'})`);
    paragraph(`Status: ${readable(report.project.status)} | Priority: ${readable(report.project.priority)}`);
  }

  heading('Executive Summary');
  paragraph(report.narrative?.summary, 10);

  heading('Performance Statistics');
  if (organization) {
    paragraph(`Projects: ${number(stats.totalProjects)} | Active: ${number(stats.activeProjects)} | Completed: ${number(stats.completedProjects)} | Delayed: ${number(stats.delayedProjects)}`);
    paragraph(`Active employees: ${number(stats.activeEmployees)}`);
  }
  paragraph(`Tasks: ${number(taskStats.total)} | Completed: ${number(taskStats.completed)} | Open: ${number(taskStats.open)} | Overdue: ${number(taskStats.overdue)} | Blocked: ${number(taskStats.blocked)} | Unassigned: ${number(taskStats.unassigned)}`);
  paragraph(`Completion rate: ${number(taskStats.completionPercentage)}%`);

  heading('Key Findings');
  bulletList(report.narrative?.highlights);

  heading('Recommendations');
  bulletList(report.narrative?.recommendations);

  heading('Employee Contributions');
  (facts.contributors || []).forEach(person => {
    paragraph(`${person.name} (${readable(person.role)}): ${number(person.assignedTasks)} assigned, ${number(person.completedTasks)} completed, ${number(person.openTasks)} open, ${number(person.overdueTasks)} overdue`);
  });
  if (!facts.contributors?.length) paragraph('No contribution records available.');

  if (organization && facts.projects?.length) {
    heading('Project Portfolio');
    facts.projects.forEach(project => {
      const task = project.taskStatistics || {};
      paragraph(`${project.name} (${project.code || 'No code'}) â€” ${readable(project.status)}, ${readable(project.priority)}. Tasks: ${number(task.total)}, completed: ${number(task.completed)}, overdue: ${number(task.overdue)}.`);
    });
  }

  if (!organization && facts.taskDetails?.length) {
    heading('Task Details (sample)');
    facts.taskDetails.forEach(task => {
      paragraph(`${task.title} â€” ${readable(task.status)}, ${readable(task.priority)}, due ${date(task.dueDate)}${task.blocked ? ', blocked' : ''}`);
    });
  }

  heading('Report Scope and Limitations');
  bulletList(reportScopeNotes(report));

  addPageIfNeeded(16);
  y += 5;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'italic');
  doc.text('Generated by DevOrbia. AI recommendations are advisory. Verify findings before making decisions.', margin, y);

  const name = (organization ? 'organization' : report.project?.code || report.project?.name || 'project')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  doc.save(`devorbia-${name}-report.pdf`);
}

function ProjectDropdown({ value, options, onChange, disabled, placeholder }) {
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value);

  return (
    <div
      className="report-project-dropdown"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className="report-project-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(current => !current)}
      >
        <span>{selected?.label || placeholder}</span>
        <span className={`report-project-chevron${open ? ' is-open' : ''}`}>⌄</span>
      </button>
      {open && (
        <div className="report-project-menu" role="listbox" aria-label="Projects">
          {options.length ? options.map(option => (
            <button
              type="button"
              role="option"
              aria-selected={option.value === value}
              className={`report-project-option${option.value === value ? ' is-selected' : ''}`}
              key={option.value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          )) : (
            <div className="report-project-empty">No projects available</div>
          )}
        </div>
      )}
    </div>
  );
}
export default function Reports() {
  const role = useAuth(s => s.user.role);
  const isAdmin = role === 'ORGANIZATION_ADMIN';
  const canGenerate = isAdmin || role === 'PROJECT_MANAGER';
  const {
    data: projects,
    loading: projectsLoading,
    error: projectsError,
    query: projectQuery,
    setQuery: setProjectQuery
  } = useCollection('projects', { archived: 'false', limit: 100 });

  const [projectId, setProjectId] = useState('');
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function generate(type) {
    setBusy(true);
    setError('');
    setReport(null);
    try {
      const result = await send(
        'post',
        type === 'ORGANIZATION'
          ? '/ai/organization/report'
          : `/ai/projects/${projectId}/report`
      );
      setReport(result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!canGenerate) {
    return <>
      <PageHeader eyebrow="WORKSPACE INTELLIGENCE" title="Reports" description="Generate evidence-based project and organization performance reports." />
      <Panel><Empty title="Access restricted" text="Reports are available to Organization Admins and Project Managers." /></Panel>
    </>;
  }

  return <>
    <PageHeader
      eyebrow="WORKSPACE INTELLIGENCE"
      title="AI Reports"
      description="Generate professional reports from verified project and organization records, then export them as PDF."
    />

    <div className="report-generator-grid">
      <Panel title="Project report" description="Analyze delivery progress, tasks, contributors, blockers and project recommendations.">
        <div className="report-generator-controls">
          <ProjectDropdown
            value={projectId}
            onChange={value => {
              setProjectId(value);
              setReport(null);
              setError('');
            }}
            placeholder="Select a project"
            options={(projects?.items || []).map(project => ({
              value: project._id,
              label: `${project.name}${project.code ? ` (${project.code})` : ''}`
            }))}
            disabled={projectsLoading || busy}
          />
          <Button
            onClick={() => generate('PROJECT')}
            disabled={!projectId || busy}
            busy={busy && !report}
          >
            <Sparkles size={16} /> Generate project report
          </Button>
        </div>
        {(projects?.pages || 0) > 1 && <div className="report-generator-controls">
          <Button
            variant="secondary"
            disabled={projectsLoading || projectQuery.page <= 1}
            onClick={() => setProjectQuery(current => ({
              ...current,
              page: Math.max(1, current.page - 1)
            }))}
          >
            Previous projects
          </Button>
          <span>Page {projects.page} of {projects.pages} ({number(projects.total)} projects)</span>
          <Button
            variant="secondary"
            disabled={projectsLoading || projectQuery.page >= projects.pages}
            onClick={() => setProjectQuery(current => ({
              ...current,
              page: Math.min(projects.pages, current.page + 1)
            }))}
          >
            Next projects
          </Button>
        </div>}
        {projectsLoading && <Loading />}
        <ErrorBox error={projectsError} />
        {!projectsLoading && !projects?.items?.length && <p className="report-help">No accessible current projects were found.</p>}
      </Panel>

      {isAdmin && <Panel title="Organization report" description="Review organization-wide delivery, project portfolio, employee contributions and delayed work.">
        <div className="report-generator-controls">
          <p>Includes all projects and available active employee records in your organization.</p>
          <Button onClick={() => generate('ORGANIZATION')} disabled={busy} busy={busy && !report}>
            <Building2 size={16} /> Generate organization report
          </Button>
        </div>
      </Panel>}
    </div>

    <ErrorBox error={error} />

    {busy && <Panel><Loading /><p className="report-loading-note">Generating the report from workspace records and preparing AI insights. This may take a little time.</p></Panel>}

    {!busy && !report && <Panel>
      <Empty
        title="No report generated yet"
        text="Choose a project or generate an organization report to view performance insights and download a PDF."
        action={<FileText size={24} />}
      />
    </Panel>}

    {report && <>
      <div className="report-result-heading">
        <div><h2>Generated report</h2><p>Review the report below or export a PDF copy.</p></div>
        <div>
          <Button variant="secondary" onClick={() => downloadReport(report)}>
            <Download size={16} /> Download PDF
          </Button>
          <Button variant="subtle" onClick={() => setReport(null)}>
            <RefreshCw size={16} /> New report
          </Button>
        </div>
      </div>
      <ReportContent report={report} />
    </>}
  </>;
}

