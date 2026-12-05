"use server";

import { revalidatePath } from "next/cache";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { createClient } from "@/lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type SubscriptionBillingActionResult = { success: boolean; message: string };

function friendlyPaymentError(error: { code?: string; message?: string }) {
  const message = error.message?.toLowerCase() ?? "";
  if (message.includes("exceeds the remaining invoice balance")) return "Paiement refusé : le montant dépasse le solde restant de cette facture.";
  if (message.includes("cancelled invoice")) return "Paiement refusé : cette facture est annulée et ne peut plus recevoir de règlement.";
  if (message.includes("idempotency key already used")) return "Cette référence de tentative a déjà été utilisée pour un autre règlement. Rechargez la fiche avant de recommencer.";
  if (error.code === "P0002") return "Paiement refusé : la facture ou le règlement demandé est introuvable.";
  if (error.code === "42501") return "Paiement refusé : vous ne disposez pas des droits Super Admin nécessaires.";
  if (error.code === "22023") return "Paiement refusé : vérifiez le montant, la devise, le mode de paiement et les informations saisies.";
  return "Impossible d’effectuer le règlement. Consultez le journal commercial pour le motif et la référence technique.";
}


async function logBillingFailure(tenantId: string | null, action: string, message: string, reasonCode: string, details: Record<string, unknown> = {}) {
  try {
    const supabase = await createClient();
    let resolvedTenantId = tenantId;
    const invoiceId = typeof details.invoice_id === "string" ? details.invoice_id : null;
    const paymentId = typeof details.payment_id === "string" ? details.payment_id : null;
    if (!resolvedTenantId && invoiceId) {
      const { data } = await supabase.from("subscription_invoices").select("tenant_id").eq("id", invoiceId).maybeSingle();
      resolvedTenantId = data?.tenant_id ?? null;
    }
    if (!resolvedTenantId && paymentId) {
      const { data } = await supabase.from("subscription_payments").select("tenant_id").eq("id", paymentId).maybeSingle();
      resolvedTenantId = data?.tenant_id ?? null;
    }
    const { error } = await supabase.rpc("admin_log_commercial_operation", {
      p_tenant_id: resolvedTenantId, p_action: action, p_outcome: "ko",
      p_message: message.slice(0, 1000), p_reason_code: reasonCode,
      p_entity_type: "billing", p_entity_id: null,
      p_details: details, p_correlation_id: null,
    });
    if (error) console.error("[Fidigo] Commercial audit log failed:", error);
  } catch (error) {
    console.error("[Fidigo] Commercial audit log failed:", error);
  }
}


function refreshBillingPages() {
  revalidatePath("/fr/super-admin/subscriptions");
  revalidatePath("/ar-TN/super-admin/subscriptions");
  revalidatePath("/fr/super-admin");
  revalidatePath("/ar-TN/super-admin");
}

export async function recordSubscriptionPaymentAction(formData: FormData): Promise<SubscriptionBillingActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  const invoiceId = String(formData.get("invoiceId") ?? "").trim();
  const idempotencyKey = String(formData.get("idempotencyKey") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const method = String(formData.get("paymentMethod") ?? "");
  const reference = String(formData.get("reference") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const receivedAt = String(formData.get("receivedAt") ?? "").trim();
  if (!uuidPattern.test(invoiceId)) { await logBillingFailure(null, "payment.record", "Échéance invalide.", "INVALID_INVOICE_ID"); return { success: false, message: "Échéance invalide." }; }
  if (!uuidPattern.test(idempotencyKey)) { await logBillingFailure(null, "payment.record", "Identifiant de paiement invalide.", "INVALID_IDEMPOTENCY_KEY", { invoice_id: invoiceId }); return { success: false, message: "Identifiant de paiement invalide. Rechargez la fiche et réessayez." }; }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) { await logBillingFailure(null, "payment.record", "Le montant doit être supérieur à zéro.", "INVALID_PAYMENT_AMOUNT", { amount }); return { success: false, message: "Le montant doit être supérieur à zéro." }; }
  if (method !== "cash" && method !== "bank_transfer") { await logBillingFailure(null, "payment.record", "Mode de paiement invalide.", "INVALID_PAYMENT_METHOD", { method }); return { success: false, message: "Mode de paiement invalide." }; }
  if (reference.length > 160 || note.length > 1000) { await logBillingFailure(null, "payment.record", "La référence ou la note est trop longue.", "PAYMENT_TEXT_TOO_LONG", { invoice_id: invoiceId }); return { success: false, message: "La référence ou la note est trop longue." }; }
  const receivedAtPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  if (receivedAt && !receivedAtPattern.test(receivedAt)) { await logBillingFailure(null, "payment.record", "Date de paiement invalide.", "INVALID_PAYMENT_DATE", { invoice_id: invoiceId }); return { success: false, message: "Date de paiement invalide." }; }
  // datetime-local is interpreted as Tunisian local time (UTC+01:00), not the server timezone.
  const parsedDate = receivedAt ? new Date(`${receivedAt}:00+01:00`) : new Date();
  if (Number.isNaN(parsedDate.getTime())) { await logBillingFailure(null, "payment.record", "Date de paiement invalide.", "INVALID_PAYMENT_DATE", { invoice_id: invoiceId }); return { success: false, message: "Date de paiement invalide." }; }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_record_subscription_payment", {
    p_invoice_id: invoiceId,
    p_idempotency_key: idempotencyKey,
    p_amount: amount,
    p_payment_method: method,
    p_reference: reference || null,
    p_note: note || null,
    p_received_at: parsedDate.toISOString(),
  });
  if (error) {
    console.error("[Fidigo] Record subscription payment failed:", error);
    const friendlyMessage = friendlyPaymentError(error);
    await logBillingFailure(null, "payment.record", friendlyMessage, error.code || "PAYMENT_REJECTED", { invoice_id: invoiceId, amount, payment_method: method, database_message: error.message });
    return { success: false, message: friendlyMessage };
  }
  refreshBillingPages();
  return { success: true, message: "Paiement enregistré." };
}

export async function voidSubscriptionPaymentAction(paymentId: string, reason: string): Promise<SubscriptionBillingActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  if (!uuidPattern.test(paymentId) || reason.trim().length < 3 || reason.trim().length > 500) {
    await logBillingFailure(null, "payment.void", "Une raison valide est obligatoire.", "INVALID_VOID_REASON", { payment_id: paymentId });
    return { success: false, message: "Une raison valide est obligatoire." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_void_subscription_payment", {
    p_payment_id: paymentId,
    p_reason: reason.trim(),
  });
  if (error) {
    console.error("[Fidigo] Void subscription payment failed:", error);
    await logBillingFailure(null, "payment.void", error.message || "Impossible d'annuler ce règlement.", error.code || "PAYMENT_VOID_REJECTED", { payment_id: paymentId, reason });
    return { success: false, message: error.message || "Impossible d'annuler ce règlement." };
  }
  refreshBillingPages();
  return { success: true, message: "Règlement annulé avec traçabilité." };
}
