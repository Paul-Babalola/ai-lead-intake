# n8n Workflows

This directory contains exported workflow definitions for AI Lead Intake.

These workflows are for **local development and experimentation only**. Production enquiry processing runs through Supabase pg_cron, pg_net and the Next.js processing worker on Vercel. n8n is not the production processing engine.

Do not run the local n8n dispatcher concurrently with the production Supabase scheduler against the same event queue.

## Exported Workflows

### ai-lead-intake.json

Main enquiry processing workflow. Receives a webhook event from the dispatcher, claims a processing receipt, prepares the enquiry, runs mock AI analysis and saves the results back to Supabase via the completion endpoint.

Node sequence:

1. Webhook — receives the event payload
2. HTTP Request — claims the processing receipt (`/api/automation/claim`)
3. IF — proceeds only if the receipt was successfully claimed
4. Prepare Enquiry — extracts enquiry fields from the payload
5. Mock AI Analysis — produces fixed category, priority, summary and draft response
6. Save Results — posts analysis to the completion endpoint (`/api/automation/complete`)

A disabled `Analyze Enquiry - Anthropic` node is present in the workflow. This node contains the intended Claude API integration and can be enabled once API access is available.

### scheduled-dispatcher.json

Periodic dispatcher workflow. Runs on a five-minute schedule and calls the dispatch endpoint (`/api/automation/dispatch`), which atomically claims eligible events and delivers them to the main workflow webhook.

## Local Setup

### Prerequisites

- Docker Desktop
- n8n Docker Compose configuration at `~/automation/n8n`

### Start n8n

```bash
cd ~/automation/n8n
docker compose up -d
```

n8n will be available at http://localhost:5678.

### Import Workflows

1. Open http://localhost:5678 in a browser.
2. Navigate to Workflows → Import from File.
3. Import `ai-lead-intake.json`.
4. Import `scheduled-dispatcher.json`.

### Configure Credentials

Credentials must be configured separately in n8n. Never commit API keys, passwords or tokens.

Required credentials:

| Credential | Used by | Description |
|---|---|---|
| Header Auth — Webhook | ai-lead-intake webhook | `X-Webhook-Secret` matching `N8N_WEBHOOK_SECRET` |
| Header Auth — Claim | HTTP Request (claim) | Bearer token matching `N8N_CLAIM_SECRET` |
| Header Auth — Results | HTTP Request (save results) | Bearer token matching `N8N_RESULTS_SECRET` |
| Header Auth — Dispatch | Dispatch trigger | Bearer token matching `DISPATCH_SECRET` |

The local Next.js application must be running and reachable at `http://host.docker.internal:3000` for the workflows to call its endpoints.

## AI Analysis

The active workflow uses mock analysis. It produces fixed values regardless of enquiry content:

- Category: `sales`
- Priority: `normal`
- Summary: a fixed description
- Draft response: a standard template message

This is clearly labelled as mock output in the dashboard. It is not genuine AI analysis.

## Relationship to Production

The production processing path does not use n8n:

| Path | Trigger | Analysis | Status |
|---|---|---|---|
| Production | Supabase pg_cron → pg_net → Vercel | Mock (in-process) | Active |
| Local n8n | Scheduled dispatcher → n8n webhook | Mock | Local only |

The legacy dispatch, claim and complete endpoints remain in the codebase to support local n8n development. They are not called by the production scheduler.
