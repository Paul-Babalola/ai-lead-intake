import "server-only";

import { createClient } from "@/lib/supabase/server";

export async function getAdminContext() {
  const supabase = await createClient();

  // Verify the user's authentication token.
  const { data, error } = await supabase.auth.getClaims();

  const userId = data?.claims?.sub;

  if (error || typeof userId !== "string") {
    return {
      supabase,
      userId: null,
      isAdmin: false,
    };
  }

  // Check whether the user exists in admin_users.
  const { data: membership, error: membershipError } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (membershipError) {
    console.error("Admin verification failed:", membershipError);
  }

  return {
    supabase,
    userId,
    isAdmin: !membershipError && membership !== null,
  };
}
