import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const secret = process.env.N8N_CLAIM_SECRET;

  if (!secret) {
    return NextResponse.json(
      { error: "Claim endpoint is not configured." },
      { status: 503 },
    );
  }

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

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const eventId = (body as { eventId?: unknown }).eventId;

  if (
    typeof eventId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      eventId,
    )
  ) {
    return NextResponse.json(
      { error: "A valid event ID is required." },
      { status: 400 },
    );
  }

  const { data, error } = await supabaseAdmin.rpc("claim_automation_receipt", {
    p_event_id: eventId,
  });

  if (error) {
    console.error("Receipt claim failed:", error.message);

    return NextResponse.json(
      { error: "Could not claim automation receipt." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    claimed: data === true,
  });
}
