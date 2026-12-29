import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminContext } from "@/lib/supabase/admin-auth";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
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

  const { id } = await params;
  const validation = z.string().uuid().safeParse(id);

  if (!validation.success) {
    return NextResponse.json(
      { error: "A valid enquiry ID is required." },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("enquiry_activities")
    .select(
      "id, enquiry_id, actor_user_id, actor_type, action, description, metadata, created_at",
    )
    .eq("enquiry_id", validation.data)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Could not retrieve enquiry activities:", error);

    return NextResponse.json(
      { error: "Could not retrieve activity history." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    activities: data,
    count: data.length,
  });
}
