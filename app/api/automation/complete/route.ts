import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

const categories = [
  "sales",
  "support",
  "partnership",
  "billing",
  "general",
  "other",
];

const priorities = ["low", "normal", "high"];

export async function POST(request: Request) {
  const secret = process.env.N8N_RESULTS_SECRET;

  if (!secret) {
    return NextResponse.json(
      { error: "Completion endpoint is not configured." },
      { status: 503 },
    );
  }

  // Authenticate n8n.
  const authorization = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;

  const actualBuffer = Buffer.from(authorization);
  const expectedBuffer = Buffer.from(expected);

  const authorized =
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer);

  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  // Parse request body.
  let body: Record<string, unknown>;

  try {
    const parsed: unknown = await request.json();

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Invalid body");
    }

    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const {
    eventId,
    enquiryId,
    category,
    priority,
    summary,
    draft_response,
    requires_human_review,
  } = body;

  const isUuid = (value: unknown): value is string =>
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    );

  if (!isUuid(eventId) || !isUuid(enquiryId)) {
    return NextResponse.json(
      { error: "Valid event and enquiry IDs are required." },
      { status: 400 },
    );
  }

  if (
    typeof category !== "string" ||
    !categories.includes(category) ||
    typeof priority !== "string" ||
    !priorities.includes(priority) ||
    typeof summary !== "string" ||
    !summary.trim() ||
    summary.length > 2000 ||
    typeof draft_response !== "string" ||
    !draft_response.trim() ||
    draft_response.length > 4000 ||
    requires_human_review !== true
  ) {
    return NextResponse.json(
      { error: "Invalid analysis results." },
      { status: 400 },
    );
  }

  // Confirm that the event belongs to this enquiry.
  const { data: event, error: eventError } = await supabaseAdmin
    .from("automation_events")
    .select("id, enquiry_id")
    .eq("id", eventId)
    .eq("enquiry_id", enquiryId)
    .single();

  if (eventError || !event) {
    return NextResponse.json(
      { error: "Automation event not found." },
      { status: 404 },
    );
  }

  // Confirm that n8n currently owns the processing receipt.
  const { data: receipt, error: receiptError } = await supabaseAdmin
    .from("automation_event_receipts")
    .select("event_id, status")
    .eq("event_id", eventId)
    .single();

  if (receiptError || !receipt) {
    return NextResponse.json(
      { error: "Processing receipt not found." },
      { status: 404 },
    );
  }

  // Make completion retries safe.
  if (receipt.status === "completed") {
    return NextResponse.json({
      success: true,
      alreadyCompleted: true,
    });
  }

  if (receipt.status !== "processing") {
    return NextResponse.json(
      { error: "Event is not currently being processed." },
      { status: 409 },
    );
  }

  const now = new Date().toISOString();

  // Save the AI analysis to the original enquiry.
  const { error: enquiryError } = await supabaseAdmin
    .from("enquiries")
    .update({
      category,
      priority,
      summary: summary.trim(),
      draft_response: draft_response.trim(),
      requires_human_review: true,
      status: "needs_review",
      analysis_error: null,
      updated_at: now,
    })
    .eq("id", enquiryId);

  if (enquiryError) {
    console.error("Enquiry update failed:", enquiryError.message);

    return NextResponse.json(
      { error: "Could not save analysis." },
      { status: 500 },
    );
  }

  // Mark the processing receipt as completed.
  const { error: receiptUpdateError } = await supabaseAdmin
    .from("automation_event_receipts")
    .update({
      status: "completed",
      processed_at: now,
      last_error: null,
      updated_at: now,
    })
    .eq("event_id", eventId)
    .eq("status", "processing");

  if (receiptUpdateError) {
    console.error("Receipt completion failed:", receiptUpdateError.message);

    return NextResponse.json(
      { error: "Analysis saved, but receipt completion failed." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    success: true,
    status: "completed",
    enquiryId,
    humanReviewRequired: true,
  });
}
