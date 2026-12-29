import { NextResponse } from "next/server";
import { z } from "zod";
import { enquirySchema } from "@/lib/validation/enquiry";
import { supabaseSubmission } from "@/lib/supabase/submission";
import { randomUUID } from "node:crypto";
import { getAdminContext } from "@/lib/supabase/admin-auth";
import { enquiryRateLimiter } from "@/lib/redis";

function getClientIdentifier(request: Request): string | null {
  // All local requests share one development rate-limit bucket.
  if (process.env.NODE_ENV === "development") {
    return "local-development";
  }

  // Vercel provides a platform-controlled client IP header.
  if (process.env.VERCEL === "1") {
    return (
      request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      null
    );
  }

  return null;
}

export async function POST(request: Request) {
  // Rate-limit customer submissions.
  const identifier = getClientIdentifier(request);

  if (!identifier) {
    return NextResponse.json(
      { error: "Submission protection is not configured." },
      { status: 503 },
    );
  }

  try {
    const { success, limit, remaining, reset } =
      await enquiryRateLimiter.limit(identifier);

    if (!success) {
      const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));

      return NextResponse.json(
        {
          error: "Too many submissions. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfter),
            "X-RateLimit-Limit": String(limit),
            "X-RateLimit-Remaining": String(remaining),
          },
        },
      );
    }
  } catch (error) {
    console.error("Rate limiter unavailable:", error);

    return NextResponse.json(
      { error: "Submission service temporarily unavailable." },
      { status: 503 },
    );
  }

  // 1. Read the incoming request.
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request." },
      { status: 400 },
    );
  }

  // 2. Validate the customer information.
  const validation = enquirySchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      {
        error: "Invalid enquiry information.",
        details: validation.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const enquiry = validation.data;

  // 3. Generate an enquiry ID on the server.
  const enquiryId = randomUUID();

  // 4. Insert using the restricted submission client.
  const { error } = await supabaseSubmission.from("enquiries").insert({
    id: enquiryId,
    name: enquiry.name,
    email: enquiry.email,
    company: enquiry.company || null,
    subject: enquiry.subject,
    message: enquiry.message,
    status: "new",
  });

  // 5. Handle database errors.
  if (error) {
    console.error("Enquiry creation failed:", error);

    return NextResponse.json(
      { error: "Could not save your enquiry." },
      { status: 500 },
    );
  }

  // 6. Return the generated ID.
  return NextResponse.json(
    {
      message: "Enquiry received successfully.",
      enquiry: {
        id: enquiryId,
        status: "new",
      },
    },
    { status: 201 },
  );
}

export async function GET() {
  // Verify the signed-in user and admin membership.
  const { supabase, userId, isAdmin } = await getAdminContext();

  if (!userId) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  if (!isAdmin) {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 },
    );
  }

  // Retrieve enquiries using the authenticated client.
  // PostgreSQL RLS policies will enforce access.
  const { data, error } = await supabase
    .from("enquiries")
    .select(
      `
      id,
      name,
      email,
      company,
      subject,
      message,
      category,
      priority,
      summary,
      draft_response,
      requires_human_review,
      status,
      created_at
    `,
    )
    .order("created_at", {
      ascending: false,
    })
    .limit(50);

  if (error) {
    console.error("Could not retrieve enquiries:", error);

    return NextResponse.json(
      { error: "Could not retrieve enquiries." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    enquiries: data,
    count: data.length,
  });
}

const updateEnquirySchema = z
  .object({
    id: z.string().uuid(),
    status: z
      .enum([
        "new",
        "processing",
        "needs_review",
        "approved",
        "closed",
        "failed",
      ])
      .optional(),
    draft_response: z.string().trim().min(1).max(4000).optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.status !== undefined) !== (value.draft_response !== undefined),
    { message: "Provide exactly one update field." },
  );

export async function PATCH(request: Request) {
  const { supabase, userId, isAdmin } = await getAdminContext();

  if (!userId) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  if (!isAdmin) {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request." },
      { status: 400 },
    );
  }

  const validation = updateEnquirySchema.safeParse(body);

  if (!validation.success) {
    return NextResponse.json(
      { error: "Invalid update information." },
      { status: 400 },
    );
  }

  const { id, status, draft_response } = validation.data;
  const updatedAt = new Date().toISOString();

  const updateResult =
    draft_response !== undefined
      ? await supabase
          .from("enquiries")
          .update({
            draft_response,
            updated_at: updatedAt,
          })
          .eq("id", id)
          .eq("status", "needs_review")
          .select("id, name, status, draft_response, updated_at")
          .maybeSingle()
      : await supabase
          .from("enquiries")
          .update({
            status: status!,
            updated_at: updatedAt,
          })
          .eq("id", id)
          .select("id, name, status, draft_response, updated_at")
          .maybeSingle();

  const { data, error } = updateResult;

  if (error) {
    console.error("Enquiry update failed:", error);

    return NextResponse.json(
      { error: "Could not update enquiry." },
      { status: 500 },
    );
  }

  if (!data) {
    if (draft_response !== undefined) {
      const { data: existing, error: lookupError } = await supabase
        .from("enquiries")
        .select("id")
        .eq("id", id)
        .maybeSingle();

      if (lookupError) {
        console.error("Enquiry lookup failed:", lookupError);

        return NextResponse.json(
          { error: "Could not verify enquiry." },
          { status: 500 },
        );
      }

      if (existing) {
        return NextResponse.json(
          { error: "Only enquiries awaiting review can be edited." },
          { status: 409 },
        );
      }
    }

    return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
  }

  return NextResponse.json({
    message: "Enquiry updated successfully.",
    enquiry: data,
  });
}

export async function DELETE(request: Request) {
  // 1. Verify authentication and administrator membership.
  const { supabase, userId, isAdmin } = await getAdminContext();

  if (!userId) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  if (!isAdmin) {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 },
    );
  }

  // 2. Read the enquiry ID from the URL.
  const url = new URL(request.url);
  const id = url.searchParams.get("id");

  // 3. Validate the UUID.
  const validation = z.string().uuid().safeParse(id);

  if (!validation.success) {
    return NextResponse.json(
      { error: "A valid enquiry ID is required." },
      { status: 400 },
    );
  }

  // 4. Delete using the authenticated client.
  const { data, error } = await supabase
    .from("enquiries")
    .delete()
    .eq("id", validation.data)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Enquiry deletion failed:", error);

    return NextResponse.json(
      { error: "Could not delete enquiry." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
  }

  return NextResponse.json({
    message: "Enquiry deleted successfully.",
    deletedId: data.id,
  });
}
