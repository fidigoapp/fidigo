import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/lib/i18n/config";

export type MerchantDashboardActivity = {
  id: string;
  customerName: string;
  customerPhone: string;
  action: string;
  detail: string;
  date: string;
};

export type MerchantDashboardData = {
  tenantName: string;
  accountName: string | null;
  accountEmail: string | null;
  accountPhone: string | null;
  programName: string | null;
  programType: "points" | "stamps" | null;
  programDescription: string | null;
  stampsTarget: number;
  customersList: {
    id: string;
    fullName: string;
    phone: string;
    cardId: string | null;
    pointsBalance: number;
    stampsBalance: number;
    cardStatus: string | null;
  }[];
  rewardsList: {
    id: string;
    name: string;
    description: string | null;
    pointsCost: number | null;
    stampsCost: number | null;
    isActive: boolean;
  }[];
  stats: {
    customers: number;
    cards: number;
    rewards: number;
    redemptions: number;
  };
  recentActivity: MerchantDashboardActivity[];
};

export type MerchantDashboardResult =
  | { status: "ready"; data: MerchantDashboardData }
  | { status: "unavailable" };

type TransactionRow = {
  id: string;
  transaction_type: "earn_points" | "earn_stamp" | "redeem" | "adjustment";
  points_delta: number;
  stamps_delta: number;
  note: string | null;
  created_at: string;
  loyalty_card_id: string;
  reward_id: string | null;
};

function activityText(
  type: TransactionRow["transaction_type"],
  locale: Locale,
) {
  if (type === "earn_points") {
    return locale === "fr" ? "Points crédités" : "نقاط تضافت";
  }
  if (type === "earn_stamp") {
    return locale === "fr" ? "Tampon ajouté" : "طابع تزاد";
  }
  if (type === "redeem") {
    return locale === "fr" ? "Récompense utilisée" : "مكافأة تستعملت";
  }
  return locale === "fr" ? "Ajustement" : "تعديل";
}

function activityDetail(row: TransactionRow, locale: Locale) {
  if (row.transaction_type === "earn_points" && row.points_delta !== 0) {
    return `${row.points_delta > 0 ? "+" : ""}${row.points_delta} ${locale === "fr" ? "points" : "نقاط"}`;
  }
  if (row.transaction_type === "earn_stamp" && row.stamps_delta !== 0) {
    return `${row.stamps_delta > 0 ? "+" : ""}${row.stamps_delta} ${locale === "fr" ? "tampon(s)" : "طابع"}`;
  }
  return row.note ?? (locale === "fr" ? "Aucun détail" : "ما فماش تفاصيل");
}

export async function getMerchantDashboardData(
  locale: Locale,
): Promise<MerchantDashboardResult> {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getClaims();
  const userId = authData?.claims?.sub;

  if (authError || !userId) {
    return { status: "unavailable" };
  }

  // Resolve the tenant from the authenticated user's active membership.
  // Never accept a tenant ID from search params, forms, or browser state.
  const { data: membership, error: membershipError } = await supabase
    .from("tenant_members")
    .select("tenant_id")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (membershipError || !membership) {
    return { status: "unavailable" };
  }

  // Tenant RLS additionally requires the tenant itself to be active.
  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .select("id, name, status")
    .eq("id", membership.tenant_id)
    .maybeSingle();

  if (tenantError || !tenant || tenant.status !== "active") {
    return { status: "unavailable" };
  }

  const [
    profileResult,
    customersResult,
    cardsResult,
    rewardsResult,
    redemptionsResult,
    programResult,
    customersListResult,
    cardsListResult,
    rewardsListResult,
    transactionsResult,
  ] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id),
    supabase.from("loyalty_cards").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("status", "active"),
    supabase.from("rewards").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("is_active", true),
    supabase.from("loyalty_transactions").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("transaction_type", "redeem"),
    supabase.from("loyalty_programs").select("id, name, program_type, stamps_target, reward_description").eq("tenant_id", tenant.id).eq("is_active", true).order("created_at", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("customers").select("id, full_name, phone").eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(100),
    supabase.from("loyalty_cards").select("id, customer_id, points_balance, stamps_balance, status").eq("tenant_id", tenant.id).order("created_at", { ascending: false }),
    supabase.from("rewards").select("id, name, description, points_cost, stamps_cost, loyalty_program_id, is_active").eq("tenant_id", tenant.id),
    supabase.from("loyalty_transactions").select("id, transaction_type, points_delta, stamps_delta, note, created_at, loyalty_card_id, reward_id").eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(8),
  ]);

  const queryErrors = [
    profileResult.error,
    customersResult.error,
    cardsResult.error,
    rewardsResult.error,
    redemptionsResult.error,
    programResult.error,
    customersListResult.error,
    cardsListResult.error,
    rewardsListResult.error,
    transactionsResult.error,
  ];
  if (queryErrors.some(Boolean)) {
    return { status: "unavailable" };
  }

  const transactions = (transactionsResult.data ?? []) as TransactionRow[];
  const cardIds = [...new Set(transactions.map((item) => item.loyalty_card_id))];
  const rewardIds = [...new Set(transactions.flatMap((item) => item.reward_id ? [item.reward_id] : []))];

  const [cardsResultForActivity, rewardsForActivity] = await Promise.all([
    cardIds.length
      ? supabase.from("loyalty_cards").select("id, customer_id").eq("tenant_id", tenant.id).in("id", cardIds)
      : Promise.resolve({ data: [], error: null }),
    rewardIds.length
      ? supabase.from("rewards").select("id, name").eq("tenant_id", tenant.id).in("id", rewardIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (cardsResultForActivity.error || rewardsForActivity.error) {
    return { status: "unavailable" };
  }

  const cards = cardsResultForActivity.data ?? [];
  const customerIds = [...new Set(cards.map((card) => card.customer_id))];
  const customersForActivity = customerIds.length
    ? await supabase.from("customers").select("id, full_name, phone").eq("tenant_id", tenant.id).in("id", customerIds)
    : { data: [], error: null };

  if (customersForActivity.error) {
    return { status: "unavailable" };
  }

  const customerById = new Map((customersForActivity.data ?? []).map((customer) => [customer.id, customer]));
  const customerIdByCard = new Map(cards.map((card) => [card.id, card.customer_id]));
  const rewardById = new Map((rewardsForActivity.data ?? []).map((reward) => [reward.id, reward.name]));
  const dateFormatter = new Intl.DateTimeFormat(locale === "fr" ? "fr-TN" : "ar-TN", {
    dateStyle: "short",
    timeStyle: "short",
  });

  return {
    status: "ready",
    data: {
      tenantName: tenant.name,
      accountName: profileResult.data?.display_name ?? null,
      accountEmail: typeof authData.claims.email === "string" ? authData.claims.email : null,
      accountPhone: typeof authData.claims.phone === "string" ? authData.claims.phone : null,
      programName: programResult.data?.name ?? null,
      programType: programResult.data?.program_type ?? null,
      programDescription: programResult.data?.reward_description ?? null,
      stampsTarget: programResult.data?.stamps_target ?? 10,
      customersList: (customersListResult.data ?? []).map((customer) => {
        const card = (cardsListResult.data ?? []).find((item) => item.customer_id === customer.id);
        return {
          id: customer.id,
          fullName: customer.full_name,
          phone: customer.phone,
          cardId: card?.id ?? null,
          pointsBalance: card?.points_balance ?? 0,
          stampsBalance: card?.stamps_balance ?? 0,
          cardStatus: card?.status ?? null,
        };
      }),
      rewardsList: (rewardsListResult.data ?? [])
        .filter((reward) => reward.loyalty_program_id === programResult.data?.id)
        .map((reward) => ({
          id: reward.id,
          name: reward.name,
          description: reward.description,
          pointsCost: reward.points_cost,
          stampsCost: reward.stamps_cost,
          isActive: reward.is_active,
        })),
      stats: {
        customers: customersResult.count ?? 0,
        cards: cardsResult.count ?? 0,
        rewards: rewardsResult.count ?? 0,
        redemptions: redemptionsResult.count ?? 0,
      },
      recentActivity: transactions.map((transaction) => {
        const customerId = customerIdByCard.get(transaction.loyalty_card_id);
        const customer = customerId ? customerById.get(customerId) : null;
        return {
          id: transaction.id,
          customerName: customer?.full_name ?? (locale === "fr" ? "Client" : "حريف"),
          customerPhone: customer?.phone ?? "",
          action: activityText(transaction.transaction_type, locale),
          detail: transaction.reward_id
            ? rewardById.get(transaction.reward_id) ?? activityDetail(transaction, locale)
            : activityDetail(transaction, locale),
          date: dateFormatter.format(new Date(transaction.created_at)),
        };
      }),
    },
  };
}
