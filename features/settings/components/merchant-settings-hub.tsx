import Link from "next/link";
import { Building2, UserRound, UserPlus, Gift, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { Locale } from "@/lib/i18n/config";
import type { MerchantFeatureKey } from "@/features/subscriptions/types/merchant-features";

export function MerchantSettingsHub({ locale, features }: { locale: Locale; features: MerchantFeatureKey[] }) {
  const fr = locale === "fr";
  const items = [
    { href: "business", icon: Building2, title: fr ? "Informations du commerce" : "معلومات المحل", description: fr ? "Nom, logo et coordonnées de votre établissement." : "اسم المحل والشعار ومعلومات الاتصال." },
    { href: "account", icon: UserRound, title: fr ? "Mon compte" : "حسابي", description: fr ? "Informations du responsable et accès au compte." : "معلومات المسؤول والحساب." },
    { href: "customer-enrollment", icon: UserPlus, title: fr ? "Personnalisation & inscription" : "التخصيص والتسجيل", description: fr ? "Personnalisez la carte, le formulaire et les options disponibles dans votre offre." : "خصص البطاقة واستمارة التسجيل حسب العرض متاعك." },
    { href: "program", feature: "program" as MerchantFeatureKey, icon: Gift, title: fr ? "Programme & préférences" : "برنامج الوفاء والتفضيلات", description: fr ? "Consultez votre programme et les préférences d'affichage." : "شوف برنامج الوفاء وتفضيلات العرض." },
  ];
  return <section className="space-y-5">
    <div><p className="text-sm font-medium text-primary">{fr ? "Espace commerçant" : "فضاء التاجر"}</p><h1 className="mt-1 font-heading text-2xl font-semibold">{fr ? "Paramètres" : "الإعدادات"}</h1><p className="mt-1 text-sm text-secondary-text">{fr ? "Retrouvez chaque réglage dans sa propre rubrique." : "كل إعداد في قسم مستقل."}</p></div>
    <div className="grid gap-3 md:grid-cols-2">
      {items.filter((item) => item.href !== "customer-enrollment" || features.includes("branding") || (features.includes("branding") && features.includes("qr_enrollment") && features.includes("enrollment_customization")) || (features.includes("branding") && features.includes("pwa_install"))).map(({href,icon:Icon,title,description}) => <Link key={href} href={"/"+locale+"/settings/"+href} className="group">
        <Card className="h-full transition-colors group-hover:border-primary/50 group-hover:bg-muted/30"><CardContent className="flex items-center gap-4 p-5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5"/></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="mt-1 block text-sm text-secondary-text">{description}</span></span>
          <ChevronRight className="size-5 shrink-0 text-secondary-text group-hover:text-primary"/>
        </CardContent></Card>
      </Link>)}
    </div>
  </section>;
}
