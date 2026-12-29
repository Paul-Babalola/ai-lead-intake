# System Architecture

## Overview

AI Lead Intake combines Next.js, Supabase and n8n to manage customer enquiries and automate analysis and follow-up preparation.

## Components

### Next.js
- Customer enquiry form
- Request validation
- Enquiry submission API
- Administrator authentication
- Admin dashboard
- Event dispatch, claim and completion APIs

### Supabase
- PostgreSQL database
- Customer enquiry records
- Automation events
- Processing receipts
- Row Level Security

### n8n
- Webhook event reception
- Receipt claiming
- Enquiry preparation
- Mock AI analysis
- Saving analysis results
- Scheduled dispatch

### AI
Anthropic Claude is the intended AI provider. Mock analysis is currently used for pipeline testing.

## Processing Lifecycle

1. Customer submits an enquiry.
2. Next.js validates and stores the enquiry.
3. Supabase creates an automation event.
4. The dispatcher claims an eligible event.
5. The event is delivered to n8n.
6. n8n claims a processing receipt.
7. The enquiry is prepared for analysis.
8. The analysis stage generates structured results.
9. Next.js saves the results to Supabase.
10. The receipt is marked completed.
11. An administrator reviews the enquiry.

## Reliability

The implementation includes:
- Atomic event claiming.
- Concurrent worker protection using FOR UPDATE SKIP LOCKED.
- Duplicate-event prevention through processing receipts.
- Five-minute stale-processing recovery.
- Exponential delivery retry delays.
- A maximum of five delivery attempts.
- Recorded error messages.

Delivery completion and processing completion are tracked separately.

## Security

- Protected administrator routes.
- Supabase Row Level Security.
- Server-side credentials.
- Separate authentication secrets for automation endpoints.
- Human approval before customer communication.

## Deployment Status

Next.js is deployed on Vercel and connected to Supabase.

The n8n workflows have been developed and tested locally using Docker. The production connection between Vercel and n8n is pending.

The exported workflows are retained in automation/n8n/.

Production activation requires publicly accessible webhook endpoints, production credentials and end-to-end verification.
