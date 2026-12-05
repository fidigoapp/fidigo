"use server";

import { revalidatePath } from "next/cache";
import { isPlatformAdmin } from "@/lib/auth/platform-admin";
import { createClient } from "@/lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type SubscriptionBillingActionResult = { success: boolean; message: string };

function refreshBillingPages() {
  revalidatePath("/fr/super-admin/subscriptions");
  revalidatePath("/ar-TN/super-admin/subscriptions");
  revalidatePath("/fr/super-admin");
  revalidatePath("/ar-TN/super-admin");
}

export async function createSubscriptionInvoiceAction(formData: FormData): Promise<SubscriptionBillingActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  const tenantId = String(formData.get("tenantId") ?? "").trim();
  const periodStart = String(formData.get("periodStart") ?? "").trim();
  const periodEnd = String(formData.get("periodEnd") ?? "").trim();
  const dueDate = String(formData.get("dueDate") ?? "").trim();
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!uuidPattern.test(tenantId) || !datePattern.test(periodStart) || !datePattern.test(periodEnd) || !datePattern.test(dueDate)) {
    return { success: false, message: "Commerce ou dates invalides." };
  }
  if (periodEnd <= periodStart || dueDate < periodStart) {
    return { success: false, message: "Vérifiez les dates de la période et de l'échéance." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_create_subscription_invoice", {
    p_tenant_id: tenantId,
    p_period_start: periodStart,
    p_period_end: periodEnd,
    p_due_date: dueDate,
  });
  if (error) {
    console.error("[Fidigo] Create subscription invoice failed:", error);
    return { success: false, message: error.message || "Impossible de créer l'échéance." };
  }
  refreshBillingPages();
  return { success: true, message: "Échéance créée." };
}

export async function recordSubscriptionPaymentAction(formData: FormData): Promise<SubscriptionBillingActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  const invoiceId = String(formData.get("invoiceId") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const method = String(formData.get("paymentMethod") ?? "");
  const reference = String(formData.get("reference") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const receivedAt = String(formData.get("receivedAt") ?? "").trim();
  if (!uuidPattern.test(invoiceId)) return { success: false, message: "Échéance invalide." };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) return { success: false, message: "Le montant doit être supérieur à zéro." };
  if (method !== "cash" && method !== "bank_transfer") return { success: false, message: "Mode de paiement invalide." };
  if (reference.length > 160 || note.length > 1000) return { success: false, message: "La référence ou la note est trop longue." };
  const receivedAtPattern = /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/;
  if (receivedAt && !receivedAtPattern.test(receivedAt)) return { success: false, message: "Date de paiement invalide." };
  // datetime-local is interpreted as Tunisian local time (UTC+01:00), not the server timezone.
  const parsedDate = receivedAt ? new Date(`${receivedAt}:00+01:00`) : new Date();
  if (Number.isNaN(parsedDate.getTime())) return { success: false, message: "Date de paiement invalide." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_record_subscription_payment", {
    p_invoice_id: invoiceId,
    p_amount: amount,
    p_payment_method: method,
    p_reference: reference || null,
    p_note: note || null,
    p_received_at: parsedDate.toISOString(),
  });
  if (error) {
    console.error("[Fidigo] Record subscription payment failed:", error);
    return { success: false, message: error.message || "Impossible d'enregistrer le paiement." };
  }
  refreshBillingPages();
  return { success: true, message: "Paiement enregistré." };
}

export async function voidSubscriptionPaymentAction(paymentId: string, reason: string): Promise<SubscriptionBillingActionResult> {
  if (!(await isPlatformAdmin())) return { success: false, message: "Accès refusé." };
  if (!uuidPattern.test(paymentId) || reason.trim().length < 3 || reason.trim().length > 500) {
    return { success: false, message: "Une raison valide est obligatoire." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_void_subscription_payment", {
    p_payment_id: paymentId,
    p_reason: reason.trim(),
  });
  if (error) {
    console.error("[Fidigo] Void subscription payment failed:", error);
    return { success: false, message: error.message || "Impossible d'annuler ce règlement." };
  }
  refreshBillingPages();
  return { success: true, message: "Règlement annulé avec traçabilité." };
}
