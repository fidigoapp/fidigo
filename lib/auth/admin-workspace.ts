import "server-only";

import { createClient } from "@/lib/supabase/server";

export type AdminWorkspaceContext = {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  expiresAt: string;
};

/** Returns the active, database-verified Super Admin support workspace, if any. */
export async function getAdminWorkspaceContext(): Promise<AdminWorkspaceContext | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_active_merchant_workspace");

  if (error || !Array.isArray(data) || !data[0]) return null;

  const workspace = data[0] as {
    tenant_id?: unknown;
    tenant_name?: unknown;
    tenant_slug?: unknown;
    expires_at?: unknown;
  };

  if (
    typeof workspace.tenant_id !== "string" ||
    typeof workspace.tenant_name !== "string" ||
    typeof workspace.tenant_slug !== "string" ||
    typeof workspace.expires_at !== "string"
  ) return null;

  return {
    tenantId: workspace.tenant_id,
    tenantName: workspace.tenant_name,
    tenantSlug: workspace.tenant_slug,
    expiresAt: workspace.expires_at,
  };
}
