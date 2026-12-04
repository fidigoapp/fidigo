import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Checks the signed-in Supabase user against the protected platform_admins
 * allowlist. The table only permits an authenticated user to read their own
 * active membership; writes are reserved for trusted database operators.
 */
export async function isPlatformAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data: claims, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claims?.claims?.sub) {
    return false;
  }

  const { data, error } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", claims.claims.sub)
    .eq("is_active", true)
    .maybeSingle();

  return !error && Boolean(data);
}
