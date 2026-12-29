# AI Lead Intake & Follow-up Automation

An enquiry management application combining full-stack development, workflow automation, AI-assisted analysis and human-reviewed customer communication.

**Live application:** https://ai-lead-intake.vercel.app/

## Overview

AI Lead Intake helps businesses manage customer enquiries through a centralized application.

Customers submit enquiries through a web form. The application validates and stores the information in Supabase. An automation pipeline is designed to classify enquiries, assign priorities, generate summaries and prepare suggested responses for administrator review.

AI-generated responses require human approval before customer communication.

## Features

- Customer enquiry submission and validation
- Supabase database integration
- Protected administrator authentication
- Enquiry dashboard and status management
- Category and priority assignment
- AI analysis pipeline (currently using mock results)
- Suggested response display
- Human approval workflow
- Event-driven automation
- Duplicate-event prevention
- Retry and failure recovery

## Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Full-stack application |
| React | User interface |
| TypeScript | Application logic |
| Tailwind CSS | Styling |
| Supabase | Database and authentication |
| PostgreSQL | Database |
| n8n | Workflow automation |
| Docker | Local automation environment |
| Vercel | Application hosting |
| Anthropic Claude | Planned AI provider |

## Architecture

See [System Architecture](docs/architecture.md).

## Current Project Status

| Component | Status |
|---|---|
| Next.js application | Deployed on Vercel |
| Supabase | Connected |
| Customer enquiry form | Implemented |
| Admin dashboard | Implemented and tested |
| Event dispatcher | Locally tested |
| Duplicate prevention | Tested |
| Failure recovery | Tested |
| n8n workflows | Locally tested |
| Production n8n connection | Pending |
| AI analysis | Mock implementation |
| Claude integration | Pending API access |
| Email sending | Not implemented |

The n8n workflows are exported in `automation/n8n/`. They currently run locally through Docker and are not connected to the deployed Vercel application.

## Local Development

### Prerequisites

- Node.js
- npm
- Git
- Supabase project
- Docker Desktop (for local n8n)

### Installation

Clone the repository:

```bash
git clone https://github.com/Paul-Babalola/ai-lead-intake.git
cd ai-lead-intake
npm install
```

Configure environment variables:

```bash
cp .env.example .env.local
```

Populate `.env.local` with your own development credentials.

Start the development server:

```bash
npm run dev
```

Open http://localhost:3000.

### Production Build

```bash
npm run build
```

## n8n Workflows

Exported workflow definitions:

- `automation/n8n/ai-lead-intake.json`
- `automation/n8n/scheduled-dispatcher.json`

See [n8n Workflow Documentation](automation/n8n/README.md).

Credentials must be configured separately in n8n. Never commit API keys, passwords or tokens.

## Roadmap

- Complete production n8n integration
- Integrate Anthropic Claude
- Improve dashboard filtering and analytics
- Add editable AI-generated responses
- Implement administrator-approved email sending
- Add communication tracking and monitoring

## Security

- Keep secrets in environment variables
- Never commit `.env.local`
- Protect administrator endpoints
- Enforce database access policies
- Require human approval before sending customer responses

## License

No open-source licence has been assigned to this repository.
