# AI Lead Intake & Follow-up Automation

An AI-powered business automation application that helps
businesses manage, analyse and respond to customer enquiries.

## Overview

Businesses receive customer enquiries through different
channels. Manually reviewing, categorising and responding
to every enquiry can be time-consuming.

This project aims to automate parts of that process using
AI and workflow automation.

The application receives customer enquiries, stores them,
analyses their content and generates suggested responses
for human review.

## Planned Features

- Customer enquiry submission
- Input validation
- Automated enquiry processing
- AI-powered enquiry classification
- Enquiry priority assignment
- AI-generated summaries
- Suggested response generation
- Admin dashboard
- Human approval workflow
- Enquiry status tracking

## Technology Stack

| Technology   | Purpose                     |
| ------------ | --------------------------- |
| Next.js      | Full-stack application      |
| React        | User interface              |
| TypeScript   | Application programming     |
| Tailwind CSS | Styling                     |
| PostgreSQL   | Database                    |
| Supabase     | Database and authentication |
| n8n          | Workflow automation         |
| OpenAI API   | AI integration              |

## Planned Workflow

1. Customer submits an enquiry.
2. Application validates the information.
3. Enquiry is stored in the database.
4. n8n receives the enquiry.
5. AI analyses and categorises it.
6. AI generates a summary and response draft.
7. Results are saved in the database.
8. An administrator reviews and approves the draft.

## Getting Started

### Prerequisites

- Node.js
- npm
- Git

### Installation

Clone the repository:

```bash
git clone YOUR_REPOSITORY_URL
```

Navigate into the project:

```bash
cd ai-lead-intake
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

## Project Status

Currently in development.

The initial project setup has been completed.
Backend, database and automation features are
planned for subsequent development stages.

## License

To be determined.
