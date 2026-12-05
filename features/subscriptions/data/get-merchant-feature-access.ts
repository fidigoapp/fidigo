import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";

/** Feature access is resolved from the authenticated membership in Supabase.
 * The caller never supplies a tenant ID, so browser state cannot switch plans.
 */
export async function getMerchantFeatureAccess(): Promise<MerchantFeatureKey[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("merchant_get_feature_access");
  if (error || !Array.isArray(data)) {
    console.error("[Fidigo] Unable to resolve merchant feature access:", error?.message);
    return [];
  }
  return data.filter((value): value is MerchantFeatureKey => typeof value === "string") as MerchantFeatureKey[];
}

export async function merchantHasFeature(feature: MerchantFeatureKey): Promise<boolean> {
  const features = await getMerchantFeatureAccess();
  return features.includes(feature);
}
