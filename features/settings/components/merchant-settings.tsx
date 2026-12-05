import { Building2, Globe2, Mail, Phone, UserRound, QrCode, UserPlus, CalendarDays, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Locale } from "@/lib/i18n/config";

type MerchantSettingsProps = {
  locale: Locale;
  tenantName: string;
  accountName: string | null;
  accountEmail: string | null;
  accountPhone: string | null;
  programName: string | null;
  programType: "points" | "stamps" | null;
  stampsTarget: number;
};

function Detail({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-border bg-background p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-container text-primary">
        <Icon aria-hidden="true" className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-medium text-secondary-text">{label}</dt>
        <dd className="mt-1 break-words text-sm font-semibold">{value}</dd>
      </div>
    </div>
  );
}

function EnrollmentField({ label, required, icon: Icon }: { label: string; required: boolean; icon: LucideIcon }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-secondary-text" />
        <span className="text-sm font-medium">{label}</span>
      </div>
      <Badge variant={required ? "success" : "outline"}>{required ? "Obligatoire" : "Facultatif"}</Badge>
    </div>
  );
}

export function MerchantSettings({
  locale,
  tenantName,
  accountName,
  accountEmail,
  accountPhone,
  programName,
  programType,
  stampsTarget,
}: MerchantSettingsProps) {
  const isFrench = locale === "fr";
  const labels = isFrench
    ? {
        title: "Paramètres du commerce",
        description: "Consultez les informations de votre établissement, votre compte et vos préférences.",
        business: "Informations du commerce",
        account: "Informations du compte",
        program: "Programme & localisation",
        businessName: "Nom du commerce",
        manager: "Responsable",
        email: "Adresse e-mail du compte",
        phone: "Téléphone du compte",
        activeProgram: "Programme actif",
        points: "Programme à points",
        stamps: `Programme à tampons · ${stampsTarget} visites`,
        noProgram: "Aucun programme actif",
        currency: "Devise",
        language: "Langue de l’interface",
        french: "Français (Tunisie)",
        arabic: "العربية التونسية",
        readOnly: "Informations du compte connecté",
        missing: "Non renseigné",
        note: "L’adresse postale et le logo ne sont pas encore enregistrés dans le profil commerce. La langue se change avec le sélecteur en haut de page.",
        enrollment: "Inscription autonome des clients",
        enrollmentDescription: "Préparez le formulaire que vos clients verront après avoir scanné le QR code de votre commerce.",
        formFields: "Informations demandées au client",
        firstName: "Prénom",
        lastName: "Nom",
        customerPhone: "Numéro de téléphone",
        customerEmail: "Adresse e-mail",
        birthDate: "Date de naissance",
        required: "Obligatoire",
        optional: "Facultatif",
        qrTitle: "QR code d’inscription",
        qrDescription: "Ce QR code permettra à vos clients d’ouvrir directement votre formulaire d’inscription.",
        qrPending: "Le lien et le QR code seront générés lors de l’activation de l’inscription.",
        preview: "Aperçu de l’inscription",
        previewText: "Le client pourra créer sa carte sans installer d’application.",
        setup: "Configuration visuelle — en attente de connexion à l’inscription réelle",
      }
    : {
        title: "إعدادات المحل",
        description: "شوف معلومات المحل والحساب والتفضيلات متاعك.",
        business: "معلومات المحل",
        account: "معلومات الحساب",
        program: "برنامج الوفاء واللغة",
        businessName: "اسم المحل",
        manager: "المسؤول",
        email: "البريد الإلكتروني للحساب",
        phone: "رقم التليفون للحساب",
        activeProgram: "برنامج الوفاء النشيط",
        points: "برنامج نقاط",
        stamps: `برنامج طوابع · ${stampsTarget} زيارات`,
        noProgram: "ما فماش برنامج نشيط",
        currency: "العملة",
        language: "لغة الواجهة",
        french: "Français (Tunisie)",
        arabic: "العربية التونسية",
        readOnly: "معلومات الحساب المتصل",
        missing: "موش معبّى",
        note: "العنوان والشعار موش مسجلين توّة في ملف المحل. تنجم تبدّل اللغة من القائمة اللي فوق.",
        enrollment: "تسجيل الحرفاء وحدهم",
        enrollmentDescription: "حضّر الاستمارة اللي يشوفها الحريف بعد ما يعمل scan لـ QR متاع المحل.",
        formFields: "المعلومات المطلوبة من الحريف",
        firstName: "الاسم",
        lastName: "اللقب",
        customerPhone: "رقم التليفون",
        customerEmail: "البريد الإلكتروني",
        birthDate: "تاريخ الولادة",
        required: "إجباري",
        optional: "اختياري",
        qrTitle: "QR code للتسجيل",
        qrDescription: "الحريف ينجم يفتح استمارة التسجيل مباشرة بالكود هذا.",
        qrPending: "الرابط والـ QR code يتعملوا وقت تفعيل التسجيل.",
        preview: "معاينة التسجيل",
        previewText: "الحريف ينجم يعمل بطاقة وفاء من غير ما يثبت تطبيق.",
        setup: "إعداد بصري — يستنى ربط التسجيل الحقيقي",
      };

  return (
    <section id="settings" className="scroll-mt-24 space-y-4">
      <div>
        <p className="text-sm font-medium text-primary">{labels.readOnly}</p>
        <h2 className="mt-1 font-heading text-xl font-semibold">{labels.title}</h2>
        <p className="mt-1 text-sm text-secondary-text">{labels.description}</p>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 aria-hidden="true" className="size-5 text-primary" />
            {labels.business}
          </CardTitle>
          <CardDescription>{labels.businessName}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Detail icon={Building2} label={labels.businessName} value={tenantName} />
          <Detail icon={Globe2} label={labels.currency} value="TND — Dinar tunisien" />
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserRound aria-hidden="true" className="size-5 text-primary" />
            {labels.account}
          </CardTitle>
          <CardDescription>{labels.readOnly}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Detail icon={UserRound} label={labels.manager} value={accountName || labels.missing} />
          {accountEmail ? <Detail icon={Mail} label={labels.email} value={accountEmail} /> : null}
          {accountPhone ? <Detail icon={Phone} label={labels.phone} value={accountPhone} /> : null}
        </CardContent>
      </Card>

      <Card className="border-primary/20 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus aria-hidden="true" className="size-5 text-primary" />
            {labels.enrollment}
          </CardTitle>
          <CardDescription>{labels.enrollmentDescription}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-3">
            <p className="text-sm font-semibold">{labels.formFields}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <EnrollmentField icon={UserRound} label={labels.firstName} required />
              <EnrollmentField icon={UserRound} label={labels.lastName} required />
              <EnrollmentField icon={Phone} label={labels.customerPhone} required />
              <EnrollmentField icon={Mail} label={labels.customerEmail} required={false} />
              <EnrollmentField icon={CalendarDays} label={labels.birthDate} required={false} />
            </div>
            <p className="text-xs leading-5 text-secondary-text">{labels.setup}</p>
          </div>
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-primary/30 bg-primary/5 p-5 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-white text-primary shadow-sm">
              <QrCode aria-hidden="true" className="size-8" />
            </span>
            <h3 className="mt-3 text-sm font-semibold">{labels.qrTitle}</h3>
            <p className="mt-1 text-xs leading-5 text-secondary-text">{labels.qrDescription}</p>
            <Badge variant="outline" className="mt-3">{labels.preview}</Badge>
            <p className="mt-3 text-xs leading-5 text-secondary-text">{labels.qrPending}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe2 aria-hidden="true" className="size-5 text-primary" />
            {labels.program}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">{labels.activeProgram}</p>
              <p className="mt-1 text-sm text-secondary-text">{programName || labels.noProgram}</p>
            </div>
            <Badge variant={programType ? "success" : "outline"}>
              {programType === "points" ? labels.points : programType === "stamps" ? labels.stamps : labels.noProgram}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div>
              <p className="text-sm font-medium">{labels.language}</p>
              <p className="mt-1 text-sm text-secondary-text">{isFrench ? labels.french : labels.arabic}</p>
            </div>
            <Badge variant="outline">{isFrench ? "FR" : "AR"}</Badge>
          </div>
          <p className="text-xs leading-5 text-secondary-text">{labels.note}</p>
        </CardContent>
      </Card>
    </section>
  );
}
