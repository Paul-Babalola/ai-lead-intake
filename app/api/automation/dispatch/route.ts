import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

const BATCH_SIZE = 5;
const MAX_ATTEMPTS = 5;

type AutomationEvent = {
  id: string;
  enquiry_id: string;
  attempts: number;
};

export async function POST(request: Request) {
  // Protect this endpoint from public access.
  const dispatchSecret = process.env.DISPATCH_SECRET;

  if (!dispatchSecret) {
    return NextResponse.json(
      { error: "Dispatcher is not configured." },
      { status: 503 },
    );
  }

  const authorization = request.headers.get("authorization");

  if (authorization !== `Bearer ${dispatchSecret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  const webhookSecret = process.env.N8N_WEBHOOK_SECRET;

  if (!webhookUrl || !webhookSecret) {
    return NextResponse.json(
      { error: "n8n integration is not configured." },
      { status: 503 },
    );
  }

  // Claim a batch of pending events atomically.
  const { data: events, error: claimError } = await supabaseAdmin.rpc(
    "claim_automation_events",
    {
      batch_size: BATCH_SIZE,
    },
  );

  if (claimError) {
    console.error("Could not claim automation events:", claimError);

    return NextResponse.json(
      { error: "Could not retrieve automation events." },
      { status: 500 },
    );
  }

  const results = {
    claimed: events?.length ?? 0,
    delivered: 0,
    failed: 0,
  };

  for (const event of (events ?? []) as AutomationEvent[]) {
    try {
      // Retrieve the enquiry associated with this event.
      const { data: enquiry, error: enquiryError } = await supabaseAdmin
        .from("enquiries")
        .select("id, name, email, company, subject, message, created_at")
        .eq("id", event.enquiry_id)
        .single();

      if (enquiryError || !enquiry) {
        throw new Error("Could not retrieve associated enquiry.");
      }

      // Send the event to n8n.
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Secret": webhookSecret,
        },
        body: JSON.stringify({
          eventId: event.id,
          eventType: "enquiry.created",
          enquiryId: enquiry.id,
          enquiry,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new Error(`n8n returned HTTP ${response.status}.`);
      }

      // n8n accepted the event.
      const { error: updateError } = await supabaseAdmin
        .from("automation_events")
        .update({
          status: "completed",
          processed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          last_error: null,
          claimed_at: null,
        })
        .eq("id", event.id)
        .eq("status", "processing");

      if (updateError) {
        throw new Error("Could not record successful delivery.");
      }

      results.delivered++;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";

      console.error(`Automation event ${event.id} failed:`, message);

      const exhausted = event.attempts >= MAX_ATTEMPTS;

      // Exponential backoff: 1, 2, 4, 8 minutes.
      const delayMinutes = Math.min(60, 2 ** Math.max(0, event.attempts - 1));

      const nextAttempt = new Date(
        Date.now() + delayMinutes * 60 * 1000,
      ).toISOString();

      const { error: updateError } = await supabaseAdmin
        .from("automation_events")
        .update({
          status: "failed",
          last_error: message.slice(0, 1000),
          next_attempt_at: nextAttempt,
          updated_at: new Date().toISOString(),
          claimed_at: null,
        })
        .eq("id", event.id)
        .eq("status", "processing");

      if (updateError) {
        console.error(`Could not record failure for ${event.id}:`, updateError);
      }

      results.failed++;
    }
  }

  return NextResponse.json({
    message: "Automation dispatch completed.",
    results,
  });
}
