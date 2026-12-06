
import mongoose from 'mongoose';
import {
  User,
  Employee,
  Organization,
  Department,
  Team,
  Project,
  Task,
  LeaveRequest,
  Notification
} from '../src/models/index.js';
import { hashPassword } from '../src/utils/security.js';
import { workdays, utcDay } from '../src/utils/domain.js';

const ORGANIZATIONS = [
  {
    slug: 'nexora',
    name: 'Nexora Technologies',
    city: 'Chennai',
    description: 'Software engineering, cloud solutions, and digital products.'
  },
  {
    slug: 'byteforge',
    name: 'ByteForge Systems',
    city: 'Coimbatore',
    description: 'Enterprise software, automation, and application development.'
  }
];

const PEOPLE = [
  ['admin', 'Arjun Kumar', 'ORGANIZATION_ADMIN', 'Organization Administrator'],
  ['pm', 'Karthik Raj', 'PROJECT_MANAGER', 'Project Manager'],
  ['pm2', 'Sanjay Kumar', 'PROJECT_MANAGER', 'Project Manager'],
  ['lead', 'Vignesh Kumar', 'TEAM_LEADER', 'Engineering Team Lead'],
  ['employee', 'Nithya Devi', 'EMPLOYEE', 'Full Stack Developer'],
  ['dev', 'Praveen Kumar', 'EMPLOYEE', 'Backend Developer'],
  ['design', 'Priya Dharshini', 'EMPLOYEE', 'UI/UX Designer'],
  ['qa', 'Divya Lakshmi', 'EMPLOYEE', 'QA Engineer']
];

export async function createFixtures({
  password,
  now = new Date(),
  session
} = {}) {
  if (!password || password.length < 12) {
    throw new Error('A sample password of at least 12 characters is required.');
  }

  const passwordHash = await hashPassword(password);
  const organizations = [];

  for (const definition of ORGANIZATIONS) {
    const adminId = newId();

    const organization = (
      await Organization.create([{
        name: definition.name,
        slug: definition.slug,
        email: `hello@${definition.slug}.example.test`,
        description: definition.description,
        website: 'https://example.com',
        adminUserId: adminId
      }], { session })
    )[0];

    const users = {};
    const employees = {};

    for (const [key, name, role, jobTitle] of PEOPLE) {
      const userId = key === 'admin' ? adminId : newId();
      const email = `${key}@${definition.slug}.example.test`;

      const user = (
        await User.create([{
          _id: userId,
          organizationId: organization._id,
          name,
          email,
          role,
          status: 'ACTIVE',
          passwordHash
        }], { session })
      )[0];

      users[key] = user;

      const employee = (
        await Employee.create([{
          organizationId: organization._id,
          userId: user._id,
          name,
          email,
          role,
          status: 'ACTIVE',
          jobTitle,
          hoursPerWeek: 40,
          experienceYears: {
            admin: 6,
            pm: 5,
            pm2: 5,
            lead: 4,
            employee: 2,
            dev: 3,
            design: 2,
            qa: 2
          }[key],
          joiningDate: day(-120),
          skills: {
            admin: ['Leadership', 'Planning', 'Communication'],
            pm: ['Project Management', 'Agile', 'Planning'],
            pm2: ['Project Management', 'Agile', 'Planning'],
            lead: ['JavaScript', 'Code Review', 'Node.js'],
            employee: ['React', 'Node.js', 'MongoDB'],
            dev: ['Node.js', 'Express.js', 'MongoDB'],
            design: ['Figma', 'UI/UX Design', 'Prototyping'],
            qa: ['Software Testing', 'API Testing', 'Postman']
          }[key]
        }], { session })
      )[0];

      employees[key] = employee;
    }

    const engineering = (
      await Department.create([{
        organizationId: organization._id,
        name: 'Software Engineering',
        description: 'Frontend, backend, and application engineering.',
        headId: employees.lead._id
      }], { session })
    )[0];

    const product = (
      await Department.create([{
        organizationId: organization._id,
        name: 'Product & Design',
        description: 'Product experience and interface design.',
        headId: employees.design._id
      }], { session })
    )[0];

    const quality = (
      await Department.create([{
        organizationId: organization._id,
        name: 'Quality Assurance',
        description: 'Software quality, test automation, and release validation.',
        headId: employees.qa._id
      }], { session })
    )[0];

    const frontendTeam = (
      await Team.create([{
        organizationId: organization._id,
        name: 'Frontend Engineering',
        description: 'Web application interfaces and user experience.',
        departmentId: engineering._id,
        leaderId: employees.lead._id
      }], { session })
    )[0];

    const backendTeam = (
      await Team.create([{
        organizationId: organization._id,
        name: 'Backend Engineering',
        description: 'APIs, business logic, and database services.',
        departmentId: engineering._id,
        leaderId: employees.lead._id
      }], { session })
    )[0];

    const designTeam = (
      await Team.create([{
        organizationId: organization._id,
        name: 'Product Design',
        description: 'Interface design, prototypes, and design systems.',
        departmentId: product._id,
        leaderId: employees.design._id
      }], { session })
    )[0];

    const qaTeam = (
      await Team.create([{
        organizationId: organization._id,
        name: 'QA Automation',
        description: 'Automated testing and release verification.',
        departmentId: quality._id,
        leaderId: employees.qa._id
      }], { session })
    )[0];

    const assignments = [
      ['pm', engineering, backendTeam, employees.admin._id],
      ['lead', engineering, frontendTeam, employees.pm._id],
      ['employee', engineering, frontendTeam, employees.lead._id],
      ['dev', engineering, backendTeam, employees.lead._id],
      ['design', product, designTeam, employees.pm._id],
      ['qa', quality, qaTeam, employees.lead._id]
    ];

    for (const [key, department, team, reportsToId] of assignments) {
      await Employee.updateOne(
        { _id: employees[key]._id },
        {
          $set: {
            departmentId: department._id,
            teamId: team._id,
            reportsToId
          }
        },
        { session }
      );
    }

    await Employee.updateOne(
      { _id: employees.admin._id },
      { $set: { departmentId: engineering._id } },
      { session }
    );

    await Organization.updateOne(
      { _id: organization._id },
      { $set: { leaveDelegateId: employees.pm._id } },
      { session }
    );

    const projectDefinitions = [
      {
        code: 'EMP',
        name: 'Employee Management Portal',
        description: 'Employee profiles, permissions, and organization workflows.',
        priority: 'HIGH',
        team: frontendTeam,
        members: [employees.employee, employees.design]
      },
      {
        code: 'API',
        name: 'API Integration Platform',
        description: 'Secure APIs, validation, and service integration.',
        priority: 'CRITICAL',
        team: backendTeam,
        members: [employees.dev, employees.employee]
      },
      {
        code: 'QAS',
        name: 'Quality Automation Suite',
        description: 'Automated regression tests and release verification.',
        priority: 'MEDIUM',
        team: qaTeam,
        members: [employees.qa, employees.dev]
      }
    ];

    const projects = [];

    for (const item of projectDefinitions) {
      const project = (
        await Project.create([{
          organizationId: organization._id,
          name: item.name,
          code: item.code,
          description: item.description,
          managerId: employees.pm._id,
          teamIds: [item.team._id],
          memberIds: item.members.map(member => member._id),
          requiredSkills: ['JavaScript', 'Node.js', 'MongoDB'],
          tags: ['Software Development', 'Sample Data'],
          startDate: day(-20),
          dueDate: day(30),
          priority: item.priority,
          status: 'ACTIVE',
          createdBy: users.pm._id
        }], { session })
      )[0];

      projects.push(project);
    }

    const taskDefinitions = [
      ['Implement employee login', 0, 'employee', 'IN_PROGRESS', 'HIGH'],
      ['Build dashboard API', 1, 'dev', 'TODO', 'CRITICAL'],
      ['Create responsive employee profile', 0, 'design', 'REVIEW', 'MEDIUM'],
      ['Write authentication test cases', 2, 'qa', 'TODO', 'HIGH'],
      ['Add request validation middleware', 1, 'dev', 'IN_PROGRESS', 'HIGH'],
      ['Review frontend accessibility', 0, 'employee', 'DONE', 'MEDIUM'],
      ['Automate regression tests', 2, 'qa', 'IN_PROGRESS', 'HIGH'],
      ['Document API endpoints', 1, 'lead', 'TODO', 'LOW']
    ];

    const tasks = [];

    for (let index = 0; index < taskDefinitions.length; index++) {
      const [title, projectIndex, assigneeKey, status, priority] =
        taskDefinitions[index];

      const completed = status === 'DONE';

      const task = (
        await Task.create([{
          organizationId: organization._id,
          projectId: projects[projectIndex]._id,
          title,
          description: `Work item for ${projects[projectIndex].name}.`,
          assigneeId: employees[assigneeKey]._id,
          teamId: projectDefinitions[projectIndex].team._id,
          createdBy: users.pm._id,
          priority,
          status,
          startDate: day(-5),
          dueDate: day(7 + index),
          estimatedHours: 8,
          remainingHours: completed ? 0 : 8,
          complexity: 2,
          requiredSkills: ['JavaScript', 'Testing'],
          tags: ['Development'],
          ...(completed
            ? {
                completedAt: day(-1),
                completedAssigneeId: employees[assigneeKey]._id,
                completedBy: employees.lead._id
              }
            : {})
        }], { session })
      )[0];

      tasks.push(task);
    }

    await Task.updateOne(
      { _id: tasks[4]._id },
      { $set: { dependencies: [tasks[1]._id] } },
      { session }
    );

    await LeaveRequest.create([{
      organizationId: organization._id,
      employeeId: employees.employee._id,
      type: 'PAID',
      startDate: day(5),
      endDate: day(7),
      days: workdays(day(5), day(7)),
      reason: 'Planned personal leave.',
      status: 'PENDING'
    }], { session });

    await LeaveRequest.create([{
      organizationId: organization._id,
      employeeId: employees.design._id,
      type: 'SICK',
      startDate: day(-2),
      endDate: day(-1),
      days: workdays(day(-2), day(-1)),
      reason: 'Medical rest.',
      status: 'APPROVED',
      decidedBy: employees.pm._id,
      decisionNote: 'Approved for the requested dates.'
    }], { session });

    const leaves = await LeaveRequest.find({
      organizationId: organization._id
    }).sort({ createdAt: -1, _id: -1 }).session(session);

    for (const user of Object.values(users)) {
      await Notification.create([{
        organizationId: organization._id,
        userId: user._id,
        title: 'Welcome to DevOrbia',
        message: `Explore projects, tasks, and team updates at ${definition.name}.`,
        path: '/app',
        eventKey: `sample-welcome:${user._id}`
      }], { session });
    }

    organizations.push({
      organization,
      users,
      employees,
      departments: [engineering, product, quality],
      teams: [frontendTeam, backendTeam, designTeam, qaTeam],
      projects,
      tasks,
      leaves,
    });
  }

  return { platform: null, organizations };
}
