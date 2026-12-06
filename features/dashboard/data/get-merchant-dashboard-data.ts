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
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  accountName: string | null;
  accountEmail: string | null;
  accountPhone: string | null;
  programs: {
    id: string;
    name: string;
    programType: "points" | "stamps";
    pointsPerTnd: number;
    stampsTarget: number;
    rewardDescription: string | null;
    isActive: boolean;
    setupCompleted: boolean;
    rewardsCount: number;
    rewards: { id: string; name: string; description: string | null; pointsCost: number | null; stampsCost: number | null }[];
    versionNumber: number;
    lifecycleStatus: "active" | "paused" | "transitioning" | "closed" | "archived";
    transitionEndsAt: string | null;
    acceptsNewMembers: boolean;
  }[];
  programId: string | null;
  programSetupCompleted: boolean;
  programName: string | null;
  pointsPerTnd: number;
  programType: "points" | "stamps" | null;
  programDescription: string | null;
  stampsTarget: number;
  rewardsList: {
    id: string;
    name: string;
    description: string | null;
    pointsCost: number | null;
    stampsCost: number | null;
    isActive: boolean;
  }[];
  usage: {
    programs: number;
    maxPrograms: number | null;
    customers: number;
    maxCustomers: number | null;
  };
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
    .select("id, name, slug, status")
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
    programsListResult,
    rewardsListResult,
    transactionsResult,
    programsCountResult,
    subscriptionResult,
  ] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", userId).maybeSingle(),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id),
    supabase.from("loyalty_cards").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("status", "active"),
    supabase.from("rewards").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("is_active", true),
    supabase.from("loyalty_transactions").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("transaction_type", "redeem"),
    supabase.from("loyalty_programs").select("id, name, program_type, points_per_tnd, stamps_target, reward_description, setup_completed_at, is_active, version_number, lifecycle_status, transition_ends_at, accepts_new_members").eq("tenant_id", tenant.id).eq("is_active", true).eq("lifecycle_status", "active").eq("accepts_new_members", true).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("loyalty_programs").select("id, name, program_type, points_per_tnd, stamps_target, reward_description, setup_completed_at, is_active, version_number, lifecycle_status, transition_ends_at, accepts_new_members, program_family_id").eq("tenant_id", tenant.id).order("created_at", { ascending: false }),
    supabase.from("rewards").select("id, name, description, points_cost, stamps_cost, loyalty_program_id, is_active").eq("tenant_id", tenant.id),
    supabase.from("loyalty_transactions").select("id, transaction_type, points_delta, stamps_delta, note, created_at, loyalty_card_id, reward_id").eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(8),
    supabase.from("loyalty_programs").select("program_family_id").eq("tenant_id", tenant.id),
    supabase.rpc("merchant_get_usage_limits").maybeSingle(),
  ]);

  const queryErrors = [
    profileResult.error,
    customersResult.error,
    cardsResult.error,
    rewardsResult.error,
    redemptionsResult.error,
    programResult.error,
    programsListResult.error,
    rewardsListResult.error,
    transactionsResult.error,
    programsCountResult.error,
    subscriptionResult.error,
  ];
  if (queryErrors.some(Boolean)) {
    return { status: "unavailable" };
  }

  const usageLimits = subscriptionResult.data as { max_programs?: number | null; max_customers?: number | null } | null;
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
    hourCycle: "h23",
  });

  return {
    status: "ready",
    data: {
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      accountName: profileResult.data?.display_name ?? null,
      accountEmail: typeof authData.claims.email === "string" ? authData.claims.email : null,
      accountPhone: typeof authData.claims.phone === "string" ? authData.claims.phone : null,
      programs: (programsListResult.data ?? []).map((program) => ({
        id: program.id,
        name: program.name,
        programType: program.program_type as "points" | "stamps",
        pointsPerTnd: program.points_per_tnd,
        stampsTarget: program.stamps_target,
        rewardDescription: program.reward_description,
        isActive: program.is_active,
        setupCompleted: Boolean(program.setup_completed_at),
        rewardsCount: (rewardsListResult.data ?? []).filter((reward) => reward.loyalty_program_id === program.id).length,
        rewards: (rewardsListResult.data ?? []).filter((reward) => reward.loyalty_program_id === program.id && reward.is_active).map((reward) => ({
          id: reward.id,
          name: reward.name,
          description: reward.description,
          pointsCost: reward.points_cost,
          stampsCost: reward.stamps_cost,
        })),
        versionNumber: program.version_number ?? 1,
        lifecycleStatus: (program.lifecycle_status ?? (program.is_active ? "active" : "paused")) as "active" | "paused" | "transitioning" | "closed" | "archived",
        transitionEndsAt: program.transition_ends_at ?? null,
        acceptsNewMembers: program.accepts_new_members ?? program.is_active,
      })),
      programId: programResult.data?.id ?? null,
      programSetupCompleted: Boolean(programResult.data?.setup_completed_at),
      programName: programResult.data?.name ?? null,
      pointsPerTnd: programResult.data?.points_per_tnd ?? 1,
      programType: programResult.data?.program_type ?? null,
      programDescription: programResult.data?.reward_description ?? null,
      stampsTarget: programResult.data?.stamps_target ?? 10,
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
      usage: {
        programs: new Set((programsCountResult.data ?? []).map((program) => program.program_family_id)).size,
        maxPrograms: usageLimits?.max_programs ?? null,
        customers: customersResult.count ?? 0,
        maxCustomers: usageLimits?.max_customers ?? null,
      },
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


export type MerchantCustomerProgramCard = {
  cardId: string;
  programId: string;
  programName: string;
  programType: "points" | "stamps";
  pointsBalance: number;
  stampsBalance: number;
  stampsTarget: number;
  cardStatus: string;
  programStatus: string;
  rewards: { id: string; name: string; description: string | null; pointsCost: number | null; stampsCost: number | null }[];
};

export type MerchantCustomerItem = {
  id: string;
  fullName: string;
  phone: string;
  cardId: string | null;
  qrToken: string | null;
  pointsBalance: number;
  stampsBalance: number;
  cardStatus: string | null;
  cards: MerchantCustomerProgramCard[];
};

export type MerchantCustomerPage = {
  items: MerchantCustomerItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type MerchantHistoryPage = {
  items: MerchantDashboardActivity[];
  total: number;
  page: number;
  pageSize: number;
};

async function getActiveMerchantTenant() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getClaims();
  const userId = authData?.claims?.sub;
  if (authError || !userId) return null;

  const { data: membership, error: membershipError } = await supabase
    .from("tenant_members")
    .select("tenant_id")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (membershipError || !membership) return null;

  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .select("id, status")
    .eq("id", membership.tenant_id)
    .maybeSingle();
  if (tenantError || !tenant || tenant.status !== "active") return null;
  return { supabase, tenantId: tenant.id };
}

function safeSearchTerm(value: string) {
  return value.trim().slice(0, 80).replace(/[,%()\\"]/g, " ").replace(/\s+/g, " ");
}

export async function getMerchantCustomersPage(
  pageInput: number,
  searchInput: string,
  statusInput = "all",
): Promise<MerchantCustomerPage> {
  const pageSize = 10;
  const page = Math.max(1, Math.min(100000, Math.floor(pageInput) || 1));
  const context = await getActiveMerchantTenant();
  if (!context) return { items: [], total: 0, page, pageSize };

  const search = safeSearchTerm(searchInput);
  let matchingCustomerIds: string[] | null = null;
  let excludedCustomerIds: string[] = [];
  if (statusInput === "active" || statusInput === "blocked") {
    const { data: matchingCards, error: matchingCardsError } = await context.supabase
      .from("loyalty_cards")
      .select("customer_id")
      .eq("tenant_id", context.tenantId)
      .eq("status", statusInput);
    if (matchingCardsError) return { items: [], total: 0, page, pageSize };
    matchingCustomerIds = [...new Set((matchingCards ?? []).map((card) => card.customer_id))];
    if (!matchingCustomerIds.length) return { items: [], total: 0, page, pageSize };
  } else if (statusInput === "inactive") {
    const { data: existingCards, error: existingCardsError } = await context.supabase
      .from("loyalty_cards")
      .select("customer_id")
      .eq("tenant_id", context.tenantId);
    if (existingCardsError) return { items: [], total: 0, page, pageSize };
    excludedCustomerIds = [...new Set((existingCards ?? []).map((card) => card.customer_id))];
  }

  let query = context.supabase
    .from("customers")
    .select("id, full_name, phone, qr_token", { count: "exact" })
    .eq("tenant_id", context.tenantId)
    .order("created_at", { ascending: false });

  if (search) query = query.or(`full_name.ilike.%${search}%,phone.ilike.%${search}%`);
  if (matchingCustomerIds) query = query.in("id", matchingCustomerIds);
  if (excludedCustomerIds.length) query = query.not("id", "in", `(${excludedCustomerIds.join(",")})`);
  const { data: customers, count, error } = await query.range((page - 1) * pageSize, page * pageSize - 1);
  if (error || !customers?.length) return { items: [], total: count ?? 0, page, pageSize };

  const customerIds = customers.map((customer) => customer.id);
  const { data: cards, error: cardsError } = await context.supabase
    .from("loyalty_cards")
    .select("id, customer_id, qr_token, points_balance, stamps_balance, status, loyalty_program_id")
    .eq("tenant_id", context.tenantId)
    .in("customer_id", customerIds)
    .order("created_at", { ascending: false });
  if (cardsError) return { items: [], total: count ?? 0, page, pageSize };

  const programIds = [...new Set((cards ?? []).map((card) => card.loyalty_program_id))];
  const [programsResult, rewardsResult] = await Promise.all([
    programIds.length
      ? context.supabase.from("loyalty_programs").select("id, name, program_type, stamps_target, lifecycle_status, transition_ends_at").eq("tenant_id", context.tenantId).in("id", programIds)
      : Promise.resolve({ data: [], error: null }),
    programIds.length
      ? context.supabase.from("rewards").select("id, name, description, points_cost, stamps_cost, loyalty_program_id").eq("tenant_id", context.tenantId).in("loyalty_program_id", programIds).eq("is_active", true)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (programsResult.error || rewardsResult.error) return { items: [], total: count ?? 0, page, pageSize };

  const programById = new Map((programsResult.data ?? []).map((program) => [program.id, program]));
  type CustomerRewardRow = { id: string; name: string; description: string | null; points_cost: number | null; stamps_cost: number | null; loyalty_program_id: string };
  const rewardRows = (rewardsResult.data ?? []) as CustomerRewardRow[];
  const rewardsByProgram = new Map<string, CustomerRewardRow[]>();
  for (const reward of rewardRows) {
    const current = rewardsByProgram.get(reward.loyalty_program_id) ?? [];
    current.push(reward);
    rewardsByProgram.set(reward.loyalty_program_id, current);
  }
  const cardsByCustomer = new Map<string, NonNullable<typeof cards>>();
  for (const card of cards ?? []) {
    const current = cardsByCustomer.get(card.customer_id) ?? [];
    current.push(card);
    cardsByCustomer.set(card.customer_id, current);
  }

  return {
    items: customers.map((customer) => {
      const customerCards = cardsByCustomer.get(customer.id) ?? [];
      const latestCard = customerCards[0];
      const mappedCards = customerCards.flatMap((card) => {
        const program = programById.get(card.loyalty_program_id);
        if (!program) return [];
        return [{
          cardId: card.id,
          programId: program.id,
          programName: program.name,
          programType: program.program_type as "points" | "stamps",
          pointsBalance: card.points_balance,
          stampsBalance: card.stamps_balance,
          stampsTarget: program.stamps_target,
          cardStatus: card.status,
          programStatus: program.lifecycle_status,
          rewards: (rewardsByProgram.get(program.id) ?? []).map((reward) => ({
            id: reward.id,
            name: reward.name,
            description: reward.description,
            pointsCost: reward.points_cost,
            stampsCost: reward.stamps_cost,
          })),
        }];
      });
      return {
        id: customer.id,
        fullName: customer.full_name,
        phone: customer.phone,
        cardId: latestCard?.id ?? null,
        qrToken: customer.qr_token ?? latestCard?.qr_token ?? null,
        pointsBalance: latestCard?.points_balance ?? 0,
        stampsBalance: latestCard?.stamps_balance ?? 0,
        cardStatus: latestCard?.status ?? null,
        cards: mappedCards,
      };
    }),
    total: count ?? 0,
    page,
    pageSize,
  };
}

export async function getMerchantHistoryPage(
  pageInput: number,
  filters: { search?: string; type?: string; from?: string; to?: string },
  locale: Locale,
): Promise<MerchantHistoryPage> {
  const pageSize = 15;
  const page = Math.max(1, Math.min(100000, Math.floor(pageInput) || 1));
  const context = await getActiveMerchantTenant();
  if (!context) return { items: [], total: 0, page, pageSize };

  const search = safeSearchTerm(filters.search ?? "");
  let matchingCardIds: string[] | null = null;
  if (search) {
    const { data: matchingCustomers, error: customerError } = await context.supabase
      .from("customers")
      .select("id")
      .eq("tenant_id", context.tenantId)
      .or(`full_name.ilike.%${search}%,phone.ilike.%${search}%`);
    if (customerError || !matchingCustomers?.length) return { items: [], total: 0, page, pageSize };

    const { data: matchingCards, error: cardError } = await context.supabase
      .from("loyalty_cards")
      .select("id")
      .eq("tenant_id", context.tenantId)
      .in("customer_id", matchingCustomers.map((customer) => customer.id));
    if (cardError || !matchingCards?.length) return { items: [], total: 0, page, pageSize };
    matchingCardIds = matchingCards.map((card) => card.id);
  }

  let query = context.supabase
    .from("loyalty_transactions")
    .select("id, transaction_type, points_delta, stamps_delta, note, created_at, loyalty_card_id, reward_id", { count: "exact" })
    .eq("tenant_id", context.tenantId)
    .order("created_at", { ascending: false });

  if (matchingCardIds) query = query.in("loyalty_card_id", matchingCardIds);
  if (filters.type && ["earn_points", "earn_stamp", "redeem", "adjustment"].includes(filters.type)) {
    query = query.eq("transaction_type", filters.type as TransactionRow["transaction_type"]);
  }
  if (filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from)) {
    query = query.gte("created_at", `${filters.from}T00:00:00+01:00`);
  }
  if (filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to)) {
    query = query.lte("created_at", `${filters.to}T23:59:59.999+01:00`);
  }

  const { data: transactions, count, error } = await query.range((page - 1) * pageSize, page * pageSize - 1);
  if (error || !transactions?.length) return { items: [], total: count ?? 0, page, pageSize };

  const cardIds = [...new Set(transactions.map((item) => item.loyalty_card_id))];
  const rewardIds = [...new Set(transactions.flatMap((item) => item.reward_id ? [item.reward_id] : []))];
  const [cardsResult, rewardsResult] = await Promise.all([
    context.supabase.from("loyalty_cards").select("id, customer_id").eq("tenant_id", context.tenantId).in("id", cardIds),
    rewardIds.length
      ? context.supabase.from("rewards").select("id, name").eq("tenant_id", context.tenantId).in("id", rewardIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (cardsResult.error || rewardsResult.error) return { items: [], total: count ?? 0, page, pageSize };

  const cards = cardsResult.data ?? [];
  const customerIds = [...new Set(cards.map((card) => card.customer_id))];
  const { data: customers, error: customersError } = customerIds.length
    ? await context.supabase.from("customers").select("id, full_name, phone").eq("tenant_id", context.tenantId).in("id", customerIds)
    : { data: [], error: null };
  if (customersError) return { items: [], total: count ?? 0, page, pageSize };

  const customerById = new Map((customers ?? []).map((customer) => [customer.id, customer]));
  const customerIdByCard = new Map(cards.map((card) => [card.id, card.customer_id]));
  const rewardById = new Map((rewardsResult.data ?? []).map((reward) => [reward.id, reward.name]));
  const dateFormatter = new Intl.DateTimeFormat(locale === "fr" ? "fr-TN" : "ar-TN", {
    dateStyle: "short",
    timeStyle: "short",
    hourCycle: "h23",
  });

  return {
    items: transactions.map((transaction) => {
      const customerId = customerIdByCard.get(transaction.loyalty_card_id);
      const customer = customerId ? customerById.get(customerId) : null;
      const row = transaction as TransactionRow;
      return {
        id: transaction.id,
        customerName: customer?.full_name ?? (locale === "fr" ? "Client" : "حريف"),
        customerPhone: customer?.phone ?? "",
        action: activityText(transaction.transaction_type, locale),
        detail: transaction.reward_id
          ? rewardById.get(transaction.reward_id) ?? activityDetail(row, locale)
          : activityDetail(row, locale),
        date: dateFormatter.format(new Date(transaction.created_at)),
      };
    }),
    total: count ?? 0,
    page,
    pageSize,
  };
}
