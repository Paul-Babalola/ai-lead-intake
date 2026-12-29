# AI Lead Intake & Follow-up Automation

An enquiry management application combining full-stack development, production automation, mock AI analysis and human-reviewed customer communication.

**Live application:** https://ai-lead-intake.vercel.app/

## Overview

AI Lead Intake helps businesses manage customer enquiries through a centralized application.

Customers submit enquiries through a web form. The application validates and stores the information in Supabase. An automated processing pipeline assigns a fixed category and priority, and generates a standard mock summary and draft response. These are placeholder values — not genuine AI classification. An administrator reviews and edits the content before any customer communication takes place.

Production automation runs through Supabase pg_cron and pg_net, which schedule and trigger the Next.js processing worker on Vercel every five minutes. n8n is not used in production.

## Features

**Customer-facing**
- Enquiry submission form with validation
- Rate-limited submission endpoint

**Administrator dashboard**
- Protected administrator authentication
- Enquiry list with search, status filtering and priority filtering
- Category, priority, summary and suggested response display
- Editable mock response drafts
- Save edited drafts to the database
- Approve and close enquiry actions
- Activity history and audit log per enquiry

**Automation and reliability**
- Event-driven processing pipeline
- Atomic event claiming with `FOR UPDATE SKIP LOCKED`
- Processing receipts for duplicate-event prevention
- Exponential backoff retry scheduling
- Five-minute stale-processing recovery
- Up to five processing attempts per event

**Current limitations**
- AI analysis uses fixed placeholder values (category: sales, priority: normal, fixed summary and draft). Real Claude integration is deferred, conditional on finding a sustainable free-tier provider.
- The Approve action changes enquiry status only. Email sending is not implemented.
- Automatic database backups are not configured.

## Technology Stack

| Technology | Purpose |
|---|---|
| Next.js 16 | Full-stack application |
| React 19 | User interface |
| TypeScript | Application logic |
| Tailwind CSS 4 | Styling |
| Supabase | Database and authentication |
| PostgreSQL | Relational database |
| Supabase pg_cron | Production job scheduling |
| Supabase pg_net | Authenticated HTTP requests from the database |
| Upstash Redis | Submission rate limiting |
| n8n | Local development and workflow experimentation only |
| Docker | Local n8n environment |
| Vercel | Application hosting |
| Anthropic Claude | Intended AI provider (deferred) |

## Architecture

See [System Architecture](docs/architecture.md).

## Project Status

| Component | Status |
|---|---|
| Next.js application | Deployed on Vercel |
| Supabase | Connected |
| Customer enquiry form | Implemented and tested |
| Submission rate limiting | Implemented |
| Administrator authentication | Implemented and tested |
| Admin dashboard | Implemented and tested |
| Search and filtering | Implemented and tested |
| Editable mock response drafts | Implemented and tested |
| Human approval workflow | Implemented and tested |
| Activity history | Implemented and tested |
| Event-driven automation | Implemented and tested |
| Atomic event claiming | Implemented and tested |
| Duplicate prevention | Implemented and tested |
| Failure recovery and retry | Implemented and tested |
| Production scheduler (pg_cron + pg_net) | Configured |
| Production processing worker | Implemented and deployed |
| AI analysis | Mock implementation |
| Claude integration | Deferred — conditional on a sustainable free-tier provider |
| Email sending | Not implemented |
| Automatic database backups | Not configured |

## Local Development

### Prerequisites

- Node.js
- npm
- Git
- Supabase project
- Upstash Redis account (free tier)
- Docker Desktop (for optional local n8n)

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

Populate `.env.local` with your own credentials. See `.env.example` for the required variable names and descriptions.

Start the development server:

```bash
npm run dev
```

Open http://localhost:3000.

### Production Build

```bash
npm run build
```

## n8n Workflows (Local Development Only)

Exported workflow definitions are retained in `automation/n8n/` for local development and experimentation. n8n is not the production processing engine.

- `automation/n8n/ai-lead-intake.json` — main enquiry processing workflow
- `automation/n8n/scheduled-dispatcher.json` — periodic event dispatcher

See [n8n Workflow Documentation](automation/n8n/README.md) for setup instructions.

Do not run the local n8n dispatcher concurrently with the production Supabase scheduler against the same event queue.

## Roadmap

- Integrate Anthropic Claude to replace mock analysis (conditional on a sustainable free-tier provider)
- Implement administrator-approved email sending
- Add communication tracking and monitoring

## Security

- Keep secrets in server-side environment variables; store `PROCESS_SECRET` additionally in Supabase Vault so pg_net can send authenticated requests without exposing the secret in plain SQL
- Never commit `.env.local`
- Protect administrator endpoints with Supabase authentication and `admin_users` membership checks
- Enforce Row Level Security on all database tables
- Require human approval before any customer communication
- Rotate automation secrets if they are exposed

## License

No open-source licence has been assigned to this repository.
