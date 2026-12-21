import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET() {
  const { error } = await supabaseAdmin.from("enquiries").select("id", {
    count: "exact",
    head: true,
  });

  if (error) {
    console.error("Supabase connection error:", error);

    return NextResponse.json(
      {
        connected: false,
        message: "Database connection failed.",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({
    connected: true,
    message: "Connected to Supabase successfully!",
  });
}
