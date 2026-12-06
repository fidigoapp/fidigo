import { connection } from "next/server";
import { notFound } from "next/navigation";
import { BellRing, Store } from "lucide-react";
import { isLocale } from "@/lib/i18n/config";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ locale: string; campaignId: string }> };

export default async function MarketingNotificationPage({ params }: Props) {
  const { locale, campaignId } = await params;
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(campaignId)) notFound();

  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_get_marketing_campaign_notification", {
    p_campaign_id: campaignId,
  });
  const notification = Array.isArray(data) ? data[0] : data;
  if (error || !notification) notFound();

  const fr = locale === "fr";
  const merchantName = typeof notification.merchant_name === "string" && notification.merchant_name.trim()
    ? notification.merchant_name.trim()
    : "Fidigo";
  const logoUrl = typeof notification.merchant_logo_url === "string" && notification.merchant_logo_url.startsWith("https://")
    ? notification.merchant_logo_url
    : null;

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-10">
      <article className="w-full max-w-lg overflow-hidden rounded-3xl border border-border bg-background shadow-sm">
        <header className="flex items-center gap-3 border-b border-border px-6 py-5">
          {logoUrl ? <img src={logoUrl} alt="" className="size-12 rounded-xl object-contain" /> : <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><Store className="size-6" /></div>}
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{fr ? "Message de" : "رسالة من"}</p>
            <h1 className="truncate text-base font-semibold">{merchantName}</h1>
          </div>
        </header>
        <div className="space-y-4 px-6 py-7">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><BellRing className="size-5" /></div>
          <h2 className="text-2xl font-semibold leading-tight">{notification.title}</h2>
          <p className="whitespace-pre-wrap text-base leading-7 text-muted-foreground">{notification.message}</p>
        </div>
        <footer className="border-t border-border px-6 py-4 text-center text-xs text-muted-foreground">
          {fr ? "Notification envoyée avec Fidigo" : "تم إرسال الإشعار عبر Fidigo"}
        </footer>
      </article>
    </main>
  );
}
