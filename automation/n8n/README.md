# n8n Workflows

This directory contains exported workflow definitions for AI Lead Intake.

## Workflows

- ai-lead-intake.json: Main enquiry processing workflow.
- scheduled-dispatcher.json: Periodic event dispatcher.

## Credentials

Credentials must be configured separately in n8n. Never commit API keys, passwords or tokens.

## Current status

- Developed and tested locally using Docker.
- Mock AI analysis is currently used.
- Production integration with Vercel is pending.
- Anthropic Claude integration is pending API access.

## Local development

Start n8n using Docker Compose:

    cd ~/automation/n8n
    docker compose up -d
