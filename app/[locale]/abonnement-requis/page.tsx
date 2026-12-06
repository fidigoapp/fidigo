import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { SignOutButton } from "@/features/auth/components/sign-out-button";

async function SubscriptionRequiredContent({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const isArabic = locale === "ar-TN";

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10" dir={isArabic ? "rtl" : "ltr"} lang={locale}>
      <section className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm sm:p-10">
        <div className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-blue-50 text-xl font-black text-blue-700">F.</div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Fidigo</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
          {isArabic ? "يلزم تفعيل عرض اشتراك" : "Votre abonnement Fidigo n’est pas encore activé"}
        </h1>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          {isArabic
            ? "ما تنجمش تستعمل فضاء المحل قبل ما يتعيّنلك عرض اشتراك. اتصل بفريق Fidigo باش يفعّلولك العرض المناسب."
            : "L’accès à l’espace commerçant nécessite une offre d’abonnement active. Contactez l’équipe Fidigo pour qu’elle vous attribue une offre et définisse votre date de début."}
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href={`/${locale}/login`} className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            {isArabic ? "العودة لتسجيل الدخول" : "Retour à la connexion"}
          </Link>
          <SignOutButton locale={locale} redirectTo={`/${locale}/login`} label={isArabic ? "تسجيل الخروج" : "Se déconnecter"} />
        </div>
      </section>
    </main>
  );
}


export default function SubscriptionRequiredPage(props: {
  params: Promise<{ locale: string }>;
}) {
  return (
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-slate-50 px-4"><div className="text-sm text-slate-600">Chargement…</div></main>}>
      <SubscriptionRequiredContent {...props} />
    </Suspense>
  );
}
