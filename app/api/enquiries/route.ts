import { NextResponse } from "next/server";
import { z } from "zod";
import { enquirySchema } from "@/lib/validation/enquiry";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  // 1. Read the incoming request
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request." },
      { status: 400 },
    );
  }

  // 2. Validate the submitted information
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

  // 3. Save the enquiry to Supabase
  const { data, error } = await supabaseAdmin
    .from("enquiries")
    .insert({
      name: enquiry.name,
      email: enquiry.email,
      company: enquiry.company || null,
      subject: enquiry.subject,
      message: enquiry.message,
      status: "new",
    })
    .select("id, status, created_at")
    .single();

  // 4. Handle database errors
  if (error) {
    console.error("Enquiry creation failed:", error);

    return NextResponse.json(
      { error: "Could not save your enquiry." },
      { status: 500 },
    );
  }

  // 5. Return a successful response
  return NextResponse.json(
    {
      message: "Enquiry received successfully.",
      enquiry: data,
    },
    { status: 201 },
  );
}

export async function GET() {
  // This is a temporary development-only endpoint.
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const { data, error } = await supabaseAdmin
    .from("enquiries")
    .select("id, name, subject, priority, status, created_at")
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

    status: z.enum([
      "new",
      "processing",
      "needs_review",
      "approved",
      "closed",
      "failed",
    ]),
  })
  .strict();

export async function PATCH(request: Request) {
  // Development-only endpoint for now.
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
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

  const { id, status } = validation.data;

  const { data, error } = await supabaseAdmin
    .from("enquiries")
    .update({
      status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id, name, status, updated_at")
    .maybeSingle();

  if (error) {
    console.error("Enquiry update failed:", error);

    return NextResponse.json(
      { error: "Could not update enquiry." },
      { status: 500 },
    );
  }

  if (!data) {
    return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
  }

  return NextResponse.json({
    message: "Enquiry updated successfully.",
    enquiry: data,
  });
}

export async function DELETE(request: Request) {
  // Development-only endpoint for now.
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  // Read the enquiry ID from the URL.
  const url = new URL(request.url);
  const id = url.searchParams.get("id");

  const validation = z.string().uuid().safeParse(id);

  if (!validation.success) {
    return NextResponse.json(
      { error: "A valid enquiry ID is required." },
      { status: 400 },
    );
  }

  // Delete the matching database record.
  const { data, error } = await supabaseAdmin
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
