# System Architecture

## Overview

AI Lead Intake combines Next.js, Supabase and Vercel to manage customer enquiries and automate analysis and follow-up preparation. Production automation is driven by Supabase pg_cron and pg_net, which schedule and trigger the Next.js processing worker on Vercel without requiring a separately hosted automation service.

n8n workflows are retained in `automation/n8n/` for local development and experimentation. n8n is not part of the production architecture.

## Components

### Next.js (Vercel)

- Customer enquiry submission form
- Request validation using Zod
- Submission rate limiting via Upstash Redis
- Enquiry storage API (`POST /api/enquiries`)
- Administrator enquiry retrieval and update API (`GET`, `PATCH /api/enquiries`)
- Administrator authentication and `admin_users` membership checks
- Administrator dashboard with search, status filtering, priority filtering, editable drafts, approval actions and activity history
- Production processing worker (`POST /api/automation/process`)
- Legacy event dispatch endpoint (`POST /api/automation/dispatch`) — local n8n development only
- Receipt claim endpoint (`POST /api/automation/claim`) — local n8n development only
- Analysis completion endpoint (`POST /api/automation/complete`) — local n8n development only
- Activity history endpoint (`GET /api/enquiries/[id]/activities`)

### Supabase

- PostgreSQL database
- Supabase Auth — administrator authentication
- `enquiries` — customer enquiry records with status lifecycle
- `admin_users` — administrator membership table
- `automation_events` — event queue for processing
- `automation_event_receipts` — processing receipts for duplicate prevention
- `enquiry_activities` — activity log populated by database triggers
- Row Level Security on all tables
- `claim_automation_events(batch_size)` — atomically claims pending, retryable-failed and stale-processing events using `FOR UPDATE SKIP LOCKED`
- `claim_automation_receipt(p_event_id)` — creates or claims the receipt for an event; returns a boolean indicating ownership
- pg_cron — job scheduler running every five minutes
- pg_net — sends authenticated HTTP requests from PostgreSQL to Vercel

### Vercel

Hosts the Next.js application. Receives scheduled processing requests from Supabase pg_net. Executes the processing worker within serverless function limits.

## Production Processing Lifecycle

```
Customer submits enquiry
  → Next.js validates and rate-limits the request
  → Enquiry stored in Supabase (enquiries table)
  → Database trigger creates an automation_event (status: pending)
      No receipt is created at this point.

Supabase pg_cron fires every five minutes
  → pg_net sends authenticated POST to /api/automation/process
      (Authorization: Bearer PROCESS_SECRET, stored in Supabase Vault)

/api/automation/process
  → Stale receipt cleanup: finds processing receipts with
      attempts >= 5 and claimed_at older than five minutes,
      terminates them and reconciles the associated events
  → claim_automation_events(batch_size: 5)
      Uses FOR UPDATE SKIP LOCKED to atomically claim eligible events:
        - pending events (new submissions not yet processed)
        - failed events where next_attempt_at <= now and attempts < 5
        - processing events with an expired lease and attempts < 5 (stale recovery)
      Claimed events are set to status: processing.
  → For each claimed event:
      claim_automation_receipt(event_id)
        Creates the automation_event_receipt row if it does not exist,
        or claims an existing unclaimed receipt.
        Returns true  → this worker now owns the receipt
        Returns false → receipt is actively owned by another worker,
                        already completed, or its attempts are exhausted;
                        the worker inspects the receipt status and
                        reconciles the event safely without re-processing
      Run mock AI analysis
        category: sales
        priority: normal
        summary: generated from enquiry subject
        draft_response: standard template
        requires_human_review: true
      Update enquiry: category, priority, summary, draft_response,
                      status → needs_review
      Update receipt: status → completed
      Update event:   status → completed

Administrator opens dashboard
  → Reviews enquiry with mock analysis results
  → Edits suggested response if needed (saved to database)
  → Approves or closes the enquiry
  → All actions recorded in enquiry_activities via database trigger
```

## Reliability

| Mechanism | Detail |
|---|---|
| Atomic event claiming | `claim_automation_events` uses `FOR UPDATE SKIP LOCKED`. Concurrent workers cannot claim the same event. |
| Processing receipts | The receipt row is created by `claim_automation_receipt()` on first claim. It returns a boolean: true if this worker now owns the receipt, false if the receipt is actively owned by another worker, already completed, or its attempts are exhausted. Duplicate processing is prevented because only one worker can hold the receipt at a time. |
| Event and receipt states | `automation_events` and `automation_event_receipts` track separate concerns. In the legacy n8n path, the event is marked completed when webhook delivery succeeds; the receipt is marked completed after processing. In the production worker path, the event is marked completed after both enquiry update and receipt completion succeed. These states must not be conflated. |
| Exponential backoff | Failed events are rescheduled at 1, 2, 4, 8 minutes (capped at 60). |
| Maximum attempts | The production worker allows up to five processing attempts per event. The legacy n8n dispatcher uses event attempts for delivery retries. After exhaustion, events and receipts are marked terminally failed. |
| Stale-processing recovery | `claim_automation_events` re-claims events that have been in processing for more than five minutes. The processing worker also runs a cleanup pass on orphaned receipts at the start of each invocation. |
| Idempotent completion | `claim_automation_receipt()` returns false when the receipt is actively owned, already completed, or has exhausted its attempts. The worker inspects the receipt status and reconciles the event without re-processing the enquiry. |

## Security

| Control | Detail |
|---|---|
| Administrator authentication | Supabase Auth verifies the user token. `admin_users` membership is checked on every protected request. |
| Row Level Security | Enabled on all tables. Public users can submit new enquiries but cannot read or modify existing records. |
| Automation endpoint protection | `PROCESS_SECRET` bearer token required on `/api/automation/process`. Legacy endpoints use separate secrets. |
| Server-side credentials | Service-role key and automation secrets are never exposed to the browser. |
| Human approval | The Approve action changes enquiry status only. No email is sent automatically. |

## Status Lifecycles

### Enquiry

```
new → processing → needs_review → approved
                               → closed
               → failed
```

### Automation Event

```
pending → processing → completed
                     → failed (retryable if attempts < 5 and next_attempt_at due)
                     → failed (terminal after five attempts)
```

### Automation Event Receipt

```
(created on first claim_automation_receipt() call)
processing → completed
           → failed (terminal)
```

## Activity Logging

All significant actions — enquiry received, AI analysis completed, draft edited, enquiry approved, enquiry closed, status changed — are recorded in `enquiry_activities` via database triggers. The administrator dashboard displays the full activity history per enquiry.

## Local Development with n8n

The `automation/n8n/` directory contains two exported workflow definitions:

- `ai-lead-intake.json` — receives events via webhook, claims a receipt, runs mock analysis and saves results
- `scheduled-dispatcher.json` — polls for pending events on a schedule and delivers them to the webhook

These workflows target the legacy dispatch, claim and complete endpoints, which remain in the codebase for local development. They are not connected to the production Vercel deployment.

Do not run the n8n dispatcher concurrently with the production Supabase pg_cron scheduler against the same event queue.

## Deployment

| Service | Status |
|---|---|
| Next.js on Vercel | Live |
| Supabase | Connected |
| Supabase pg_cron + pg_net | Configured for production scheduling |
| Processing worker | Deployed |
| Mock AI analysis | Active |
| Real Claude integration | Deferred — pending API access |
| Email sending | Not implemented |
| Automatic database backups | Not configured |
