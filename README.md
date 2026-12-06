# DevOrbia

### Integrated Organizational Management Platform

DevOrbia is a full-stack organizational and project management application designed to help IT teams manage employees, projects, tasks, coordination, and performance from one centralized workspace.

It is available as a web application and a Windows desktop application.

<p align="center">
  <a href="https://devorbia.vercel.app/">Live Website</a> Â·
  <a href="https://github.com/meganathank-dev/devorbia">GitHub Repository</a> Â·
  <a href="https://github.com/meganathank-dev/devorbia/releases/latest">Download Desktop App</a>
</p>

---

## Application Access

| Version | Access |
|---|---|
| Web Application | https://devorbia.vercel.app/ |
| Windows Desktop | [Download DevOrbia Installer](https://github.com/meganathank-dev/devorbia/releases/download/v1.0.0/DevOrbia.Setup.1.0.0.exe) |
| Source Code | https://github.com/meganathank-dev/devorbia |

The Windows desktop application is packaged using Electron.

## Features

### Organization Management
- Centralized organization administration.
- Employee onboarding and management.
- Department and team organization.
- Role-based access and permissions.

### Project Management
- Create and manage organizational projects.
- Assign project managers and team members.
- Organize and assign project tasks.
- Monitor task status and project progress.
- Track project delivery and performance.

### Task Coordination
- Task assignment and progress updates.
- Task status and priority management.
- Team coordination and workload visibility.
- Project-level task monitoring.

### AI-Powered Capabilities
DevOrbia includes four AI-assisted features:

1. **AI Task Generation** â€“ Generate task suggestions to support project planning.
2. **AI Risk Analysis** â€“ Analyze project information and identify potential risks.
3. **AI Chat Assistant** â€“ Interact with an assistant for project-related support.
4. **AI Report Generation** â€“ Generate project reports with PDF export.

### Rules-Based Planning

The application also includes five rules-based planning capabilities. These provide explainable recommendations using scoped project and employee data. They are separate from the four AI-assisted tools described above.

See [Intelligence Documentation](docs/INTELLIGENCE.md) for the planning logic and limitations.

### Analytics and Reporting
- Project progress monitoring.
- Performance analysis.
- Dashboard summaries and visualizations.
- Project reports and downloadable PDF output.

### Additional Capabilities
- Authentication and role-based access.
- Password recovery and employee invitations.
- Leave management and approval workflows.
- Notifications and activity tracking.
- Responsive web interface.
- Windows desktop application.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, JavaScript, HTML5, CSS3 |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | HttpOnly cookie-based sessions, scrypt password hashing, CSRF protection |
| Desktop Application | Electron.js |
| Planning and Intelligence | Five rules-based planning capabilities and four AI-assisted tools |
| Charts | Recharts |
| API Communication | Axios |
| Development Tools | Git, GitHub, VS Code, Postman |
| Frontend Deployment | Vercel |
| Backend Hosting | Render |
| Database Hosting | MongoDB Atlas |

## Application Architecture

DevOrbia follows a modular monolith architecture. The React client communicates with the Express API, which handles authentication, tenant access, business services, and database operations.

```text
                  React Client
                       |
                   Express API
                       |
             Session and Tenant Context
                       |
                Domain Services
                 /           \
        MongoDB Repositories  Local Rules Provider
                 |
          MongoDB Replica Set
                 |
          Outbox and Alert Workers
                 |
             File Mail / SMTP
```

The web and Electron desktop clients use the application interface. Background mail and alert processing runs within the server application.

## Project Structure

```text
DevOrbia/
|
|-- client/
|   |-- src/
|       |-- api/
|       |-- components/
|       |-- features/
|       |-- hooks/
|       |-- layouts/
|       |-- pages/
|       |-- stores/
|       |-- utils/
|
|-- server/
|   |-- src/
|   |-- scripts/
|
|-- desktop/
|   |-- main.js
|   |-- preload.js
|   |-- package.json
|
|-- docs/
|-- scripts/
|-- tests/
|
|-- package.json
|-- README.md
```

## Getting Started

### Prerequisites

- Node.js 22.13 or newer
- npm
- MongoDB Community 7/8 or a MongoDB replica set
- Git

### 1. Clone the repository

```bash
git clone https://github.com/meganathank-dev/devorbia.git
cd devorbia
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure the application

```bash
npm run setup
```

This creates `.env` from `.env.example` and generates a random application secret. Existing configuration is preserved.

Keep your `.env` file private. Never commit passwords, API keys, database credentials, or application secrets.

### 4. Start the local MongoDB database

Install MongoDB Community 7/8 and make sure `mongod` is available in your system PATH. The local database helper uses a replica set named `devorbia` and stores its files in `.local-db`.

```bash
npm run db:local
```

Keep the database terminal running.

### 5. Initialize the application

Choose one initialization method.

**Option A: Demonstration environment**

```bash
npm run seed:demo
type .demo-credentials.txt
```

The demo credentials file contains generated login details. Keep it private. Do not run the bootstrap command after seeding the demo database.

**Option B: New organization environment**

Set `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_NAME`, and a unique `SUPER_ADMIN_PASSWORD` in `.env`, then run:

```bash
npm run bootstrap
```

Do not run both initialization methods on the same newly initialized database.

### 6. Start the application

```bash
npm run dev
```

Open:

http://localhost:5173

For local invitation and password-recovery emails, the default file transport writes messages to `.local-mail/*.eml`. Open the generated message and use its private link in your browser. These messages are not delivered to real inboxes. Configure SMTP if actual email delivery is required.

No external AI API key is required by the documented local setup. The documented `AI_PROVIDER` setting is `rules`.

For additional setup details, refer to [docs/SETUP.md](docs/SETUP.md).

## Available Commands

| Command | Description |
|---|---|
| `npm run setup` | Initialize environment configuration |
| `npm run db:local` | Start the local MongoDB replica set |
| `npm run dev` | Start frontend and backend development servers |
| `npm run build` | Build the frontend for production |
| `npm start` | Start the backend application |
| `npm run bootstrap` | Initialize a new platform administrator |
| `npm run seed:demo` | Create demonstration data |
| `npm run check` | Check JavaScript syntax |
| `npm run lint` | Run ESLint |
| `npm test` | Run core tests |
| `npm run test:integration` | Run API integration tests |

## Windows Desktop Application

DevOrbia is also available as a Windows desktop application built with Electron.

**Download:** [DevOrbia Windows Installer](https://github.com/meganathank-dev/devorbia/releases/download/v1.0.0/DevOrbia.Setup.1.0.0.exe)

To build the Windows installer from source:

```bash
npm install --prefix desktop
npm run dist --prefix desktop
```

The generated installer is placed in:

```text
desktop/release/
```

## Deployment

The deployed application uses:

- Vercel for the frontend.
- Render for the backend.
- MongoDB Atlas for the database.

Live application: https://devorbia.vercel.app/

Deployment configuration and additional guidance are available in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Documentation

| Document | Description |
|---|---|
| [Project Review](docs/PROJECT_REVIEW.md) | Project scope and implementation decisions |
| [Setup Guide](docs/SETUP.md) | Installation and local configuration |
| [Features](docs/FEATURES.md) | Application features and access rules |
| [Architecture](docs/ARCHITECTURE.md) | System architecture and database design |
| [API Reference](docs/API.md) | Backend API documentation |
| [Intelligence](docs/INTELLIGENCE.md) | Planning and analysis logic |
| [Security](docs/SECURITY.md) | Security implementation |
| [Demo Guide](docs/DEMO.md) | Demonstration walkthrough |
| [Deployment](docs/DEPLOYMENT.md) | Deployment instructions |
| [Validation](docs/VALIDATION.md) | Testing and validation details |
| [Troubleshooting](docs/TROUBLESHOOTING.md) | Common issues and solutions |
| [Postman Collection](docs/DevOrbia.postman_collection.json) | API request collection |
| [License](LICENSE) | Project license |
| [Third-Party Notices](THIRD_PARTY_NOTICES.md) | Third-party software notices |

## Project Information

**Project Title:** Integrated Organizational Management System through Project Coordination and Performance Analysis

**Project Type:** Full Stack Web Application and Windows Desktop Application

**Repository:** [meganathank-dev/devorbia](https://github.com/meganathank-dev/devorbia)

---

Developed as a full-stack organizational management project using the MERN technology stack.
