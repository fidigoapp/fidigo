"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import QRCode from "qrcode";
import { usePathname, useRouter } from "next/navigation";
import { Gift, Plus, Search, Sparkles, Stamp, Coins, UserPlus, X, Ban, Unlock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createCustomerAction } from "@/features/customers/actions/create-customer";
import { setLoyaltyCardStatusAction } from "@/features/customers/actions/set-loyalty-card-status";
import { createRewardAction } from "@/features/rewards/actions/create-reward";
import { addPointsAction, addStampAction, redeemRewardAction } from "@/features/transactions/actions/loyalty-operations";

type CustomerProgramCard = {
  cardId: string;
  programId: string;
  programName: string;
  programType: "points" | "stamps";
  pointsBalance: number;
  stampsBalance: number;
  stampsTarget: number;
  cardStatus: string;
  programStatus: string;
  rewards: Reward[];
};

type Customer = {
  id: string;
  fullName: string;
  phone: string;
  cardId: string | null;
  qrToken: string | null;
  pointsBalance: number;
  stampsBalance: number;
  cardStatus: string | null;
  cards: CustomerProgramCard[];
};

type Reward = {
  id: string;
  name: string;
  description: string | null;
  pointsCost: number | null;
  stampsCost: number | null;
};

type ProgramOption = { id: string; name: string; programType: "points" | "stamps"; pointsPerTnd: number; stampsTarget: number; description: string | null; rewards: { name: string; pointsCost: number | null; stampsCost: number | null }[] };

type MerchantCustomersProps = {
  locale: "fr" | "ar-TN";
  programOptions: ProgramOption[];
  programType: "points" | "stamps" | null;
  stampsTarget: number;
  customers: Customer[];
  rewards: Reward[];
  showRewardCreation?: boolean;
  canCreateCustomer?: boolean;
  canUseScanner?: boolean;
  canUseRewards?: boolean;
  totalCustomers: number;
  currentPage: number;
  pageSize: number;
  initialSearch: string;
  initialStatus: string;
};

function CustomerDetails({
  customer, rewards, programType, locale, stampsTarget, canUseScanner, canUseRewards,
}: {
  customer: Customer;
  rewards: Reward[];
  programType: "points" | "stamps" | null;
  locale: "fr" | "ar-TN";
  stampsTarget: number;
  canUseScanner: boolean;
  canUseRewards: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [points, setPoints] = useState("10");
  const [rewardId, setRewardId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [qrImage, setQrImage] = useState("");
  const isFrench = locale === "fr";

  useEffect(() => {
    let cancelled = false;
    if (!customer.qrToken) { setQrImage(""); return; }
    QRCode.toDataURL(customer.qrToken, { width: 220, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => { if (!cancelled) setQrImage(url); })
      .catch(() => { if (!cancelled) setQrImage(""); });
    return () => { cancelled = true; };
  }, [customer.qrToken]);
  const active = customer.cardStatus === "active";
  const blocked = customer.cardStatus === "blocked";
  const progress = programType === "stamps" && stampsTarget > 0
    ? Math.min(100, Math.round((customer.stampsBalance / stampsTarget) * 100))
    : 0;
  const availableRewards = rewards.filter((reward) =>
    programType === "points" ? reward.pointsCost !== null : reward.stampsCost !== null
  );

  function runOperation(operation: () => Promise<{ success: boolean; message: string }>) {
    startTransition(async () => {
      const result = await operation();
      setFeedback(result.message);
      if (result.success) router.refresh();
    });
  }

  return (
    <Card className="h-fit border-border/80 shadow-sm">
      <CardHeader className="space-y-1 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {isFrench ? "Fiche client" : "ملف الحريف"}
            </p>
            <CardTitle className="mt-1 truncate text-xl">{customer.fullName}</CardTitle>
            <CardDescription dir="ltr" className="text-start">{customer.phone}</CardDescription>
          </div>
          <Badge variant={active ? "success" : blocked ? "error" : "outline"}>
            {active
              ? (isFrench ? "Carte active" : "بطاقة نشيطة")
              : blocked
                ? (isFrench ? "Carte bloquée" : "بطاقة محظورة")
                : (isFrench ? "Sans carte active" : "ما فماش بطاقة نشيطة")}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {customer.cardId ? (
          <div className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              <p className="font-medium">{blocked ? (isFrench ? "Carte bloquée" : "البطاقة محظورة") : (isFrench ? "Gestion de la carte" : "إدارة البطاقة")}</p>
              <p className="text-xs text-muted-foreground">
                {blocked
                  ? (isFrench ? "Les points et l'historique sont conservés. Les opérations sont désactivées." : "النقاط والسجل محفوظين. العمليات متوقفة.")
                  : (isFrench ? "Vous pouvez bloquer temporairement cette carte." : "تنجم توقف البطاقة وقتياً.")}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={blocked ? "default" : "destructive"}
              disabled={isPending}
              onClick={() => {
                const nextStatus = blocked ? "active" : "blocked";
                const prompt = blocked
                  ? (isFrench ? "Débloquer cette carte ?" : "تحب تحلّ البطاقة؟")
                  : (isFrench ? "Bloquer cette carte ? Le solde et l'historique seront conservés." : "تحب تحظر البطاقة؟ النقاط والسجل يبقاو محفوظين.");
                if (!window.confirm(prompt)) return;
                startTransition(async () => {
                  const result = await setLoyaltyCardStatusAction({ loyaltyCardId: customer.cardId!, status: nextStatus });
                  setFeedback(result.message);
                  if (result.success) router.refresh();
                });
              }}
            >
              {blocked ? <Unlock aria-hidden="true" /> : <Ban aria-hidden="true" />}
              {blocked ? (isFrench ? "Débloquer la carte" : "إلغاء الحظر") : (isFrench ? "Bloquer la carte" : "حظر البطاقة")}
            </Button>
          </div>
        ) : null}
        {customer.cards.length > 1 ? (
          <div className="space-y-2 rounded-xl border p-3">
            <p className="text-sm font-semibold">{isFrench ? "Programmes du client" : "برامج الحريف"}</p>
            {customer.cards.map((item) => (
              <div key={item.cardId} className="flex items-center justify-between gap-3 border-t py-2 text-sm">
                <div className="min-w-0"><p className="truncate font-medium">{item.programName}</p><p className="text-xs text-muted-foreground">{item.programType === "points" ? (isFrench ? "Points" : "نقاط") : (isFrench ? "Tampons" : "طوابع")}</p></div>
                <span className="shrink-0 text-xs font-semibold">{item.programType === "points" ? item.pointsBalance + " pts" : item.stampsBalance + " / " + item.stampsTarget}</span>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">{isFrench ? "Pour choisir précisément la carte à créditer, utilisez le scanner QR." : "باش تختار البطاقة اللي باش تزيدلها، استعمل ماسح QR."}</p>
          </div>
        ) : null}
        {qrImage ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border p-4 text-center">
            <p className="text-sm font-semibold">{isFrench ? "QR code de la carte" : "رمز QR متاع البطاقة"}</p>
            <img src={qrImage} alt={isFrench ? "QR code de la carte client" : "رمز QR لبطاقة الحريف"} width={176} height={176} className="h-44 w-44 rounded-md bg-white p-2" />
            <p className="text-xs text-muted-foreground">{isFrench ? "À présenter au commerçant pour le scan." : "قدّم الرمز للتاجر باش يمسحو."}</p>
          </div>
        ) : null}
        <div className="rounded-xl bg-primary p-4 text-primary-foreground">
          <div className="flex items-center justify-between gap-2 text-sm text-primary-foreground/80">
            <span>{isFrench ? "Carte de fidélité" : "بطاقة الوفاء"}</span>
            <span>{programType === "points" ? (isFrench ? "Points" : "نقاط") : (isFrench ? "Tampons" : "طوابع")}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-primary-foreground/70">{isFrench ? "Solde de points" : "رصيد النقاط"}</p>
              <p dir="ltr" className="mt-1 text-3xl font-semibold">{customer.pointsBalance}</p>
            </div>
            <div>
              <p className="text-xs text-primary-foreground/70">{isFrench ? "Tampons obtenus" : "الطوابع"}</p>
              <p dir="ltr" className="mt-1 text-3xl font-semibold">
                {customer.stampsBalance}<span className="text-base font-normal text-primary-foreground/70"> / {stampsTarget}</span>
              </p>
            </div>
          </div>
          {programType === "stamps" ? (
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-white transition-all" style={{ width: progress + "%" }} />
            </div>
          ) : null}
          {programType === "stamps" ? (
            <p className="mt-2 text-xs text-primary-foreground/80">
              {Math.max(0, stampsTarget - customer.stampsBalance)} {isFrench ? "tampon(s) avant la récompense" : "طابع قبل المكافأة"}
            </p>
          ) : null}
        </div>

        {customer.cardId && active && programType && canUseScanner ? (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-semibold">{isFrench ? "Ajouter de la fidélité" : "زيد في الوفاء"}</p>
              {programType === "points" ? (
                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-xs font-medium">
                    {isFrench ? "Nombre de points" : "عدد النقاط"}
                    <Input className="mt-1" type="number" min="1" max="1000000" step="1" value={points}
                      onChange={(event) => setPoints(event.target.value)} disabled={isPending} />
                  </label>
                  <Button type="button" disabled={isPending || !Number.isSafeInteger(Number(points)) || Number(points) < 1}
                    onClick={() => runOperation(() => addPointsAction({ loyaltyCardId: customer.cardId!, points: Number(points) }))}>
                    <Coins aria-hidden="true" /> {isFrench ? "Ajouter" : "زيد"}
                  </Button>
                </div>
              ) : (
                <Button className="w-full" type="button" disabled={isPending}
                  onClick={() => runOperation(() => addStampAction({ loyaltyCardId: customer.cardId! }))}>
                  <Stamp aria-hidden="true" /> {isFrench ? "Ajouter un tampon" : "زيد طابع"}
                </Button>
              )}
            </div>
            {canUseRewards ? <div className="border-t pt-4">
              <p className="mb-2 text-sm font-semibold">{isFrench ? "Utiliser une récompense" : "استعمال مكافأة"}</p>
              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1 text-xs font-medium">
                  {isFrench ? "Récompense disponible" : "المكافأة"}
                  <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={rewardId} onChange={(event) => setRewardId(event.target.value)}
                    disabled={isPending || availableRewards.length === 0}>
                    <option value="">{isFrench ? "Choisir une récompense" : "اختار مكافأة"}</option>
                    {availableRewards.map((reward) => (
                      <option key={reward.id} value={reward.id}>
                        {reward.name} · {programType === "points" ? reward.pointsCost : reward.stampsCost}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="button" variant="outline" disabled={isPending || !rewardId}
                  onClick={() => runOperation(() => redeemRewardAction({ loyaltyCardId: customer.cardId!, rewardId }))}>
                  <Gift aria-hidden="true" /> {isFrench ? "Valider" : "أكد"}
                </Button>
              </div>
              {availableRewards.length === 0 ? (
                <p className="mt-2 text-xs text-muted-foreground">{isFrench ? "Aucune récompense configurée pour ce programme." : "ما فماش مكافآت مهيّأة للبرنامج."}</p>
              ) : null}
            </div> : null}
          </div>
        ) : (
          <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            {isFrench ? "Cette carte ne permet pas encore d'opération." : "البطاقة هاذي ما تنجمش تعمل عليها عملية توّة."}
          </p>
        )}
        {feedback ? <p aria-live="polite" className="rounded-lg bg-muted p-3 text-sm">{feedback}</p> : null}
      </CardContent>
    </Card>
  );
}

export function MerchantCustomers({ locale, programOptions, programType, stampsTarget, customers, rewards, showRewardCreation = true, canCreateCustomer = true, canUseScanner = true, canUseRewards = true, totalCustomers, currentPage, pageSize, initialSearch, initialStatus }: MerchantCustomersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [email, setEmail] = useState("");
  const [selectedProgramIds, setSelectedProgramIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState("");
  const [rewardName, setRewardName] = useState("");
  const [rewardDescription, setRewardDescription] = useState("");
  const [rewardCost, setRewardCost] = useState("10");
  const [rewardFeedback, setRewardFeedback] = useState("");
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState(initialStatus);
  const [selectedId, setSelectedId] = useState<string | null>(customers[0]?.id ?? null);
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [showRewardForm, setShowRewardForm] = useState(false);
  const isFrench = locale === "fr";

  const filteredCustomers = customers;

  function navigateCustomerPage(nextPage: number, nextSearch = search) {
    const params = new URLSearchParams(window.location.search);
    if (nextSearch.trim()) params.set("clientSearch", nextSearch.trim());
    else params.delete("clientSearch");
    if (status !== "all") params.set("clientStatus", status);
    else params.delete("clientStatus");
    params.set("clientPage", String(nextPage));
    router.push(pathname + "?" + params.toString());
  }

  function handleCustomerSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigateCustomerPage(1, search);
  }
  const selectedCustomer = customers.find((customer) => customer.id === selectedId) ?? filteredCustomers[0] ?? null;

  function handleCreateCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createCustomerAction({ fullName, phone, birthDate, email, programIds: selectedProgramIds });
      setFeedback(result.message);
      if (result.success) {
        setFullName("");
        setPhone("");
        setBirthDate("");
        setEmail("");
        setSelectedProgramIds([]);
        setShowCustomerForm(false);
        router.refresh();
      }
    });
  }

  function handleCreateReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createRewardAction({ name: rewardName, description: rewardDescription, cost: Number(rewardCost) });
      setRewardFeedback(result.message);
      if (result.success) {
        setRewardName("");
        setRewardDescription("");
        setRewardCost("10");
        setShowRewardForm(false);
        router.refresh();
      }
    });
  }

  return (
    <section id="customers" className="scroll-mt-24 space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-primary">{isFrench ? "Fidélisation" : "الوفاء"}</p>
          <h2 className="mt-1 font-heading text-2xl font-semibold tracking-tight">{isFrench ? "Gestion des clients" : "إدارة الحرفاء"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{isFrench ? "Retrouvez une fiche et gérez sa carte en quelques clics." : "لوّج على حريف وسيّر بطاقتو بسهولة."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {programType && showRewardCreation ? (
            <Button variant="outline" onClick={() => setShowRewardForm(!showRewardForm)}>
              <Gift aria-hidden="true" /> {isFrench ? "Nouvelle récompense" : "مكافأة جديدة"}
            </Button>
          ) : null}
          {canCreateCustomer ? <Button onClick={() => setShowCustomerForm(!showCustomerForm)}>
            {showCustomerForm ? <X aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
            {showCustomerForm ? (isFrench ? "Fermer" : "سكر") : (isFrench ? "Ajouter un client" : "زيد حريف")}
          </Button> : null}
        </div>
      </div>

      {showCustomerForm ? (
        <Card className="border-primary/30 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">{isFrench ? "Nouveau client" : "حريف جديد"}</CardTitle>
            <CardDescription>{isFrench ? "Choisissez un ou plusieurs programmes actifs. Chaque programme aura sa propre carte et son propre solde." : "اختار برنامج أو أكثر من البرامج النشيطة. كل برنامج عندو بطاقة ورصيد مستقل."}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateCustomer} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="text-sm font-medium">{isFrench ? "Nom complet" : "الاسم الكامل"}
                <Input className="mt-1" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} required placeholder="Ex. Amine Ben Ali" />
              </label>
              <label className="text-sm font-medium">{isFrench ? "Téléphone" : "رقم الهاتف"}
                <Input className="mt-1" dir="ltr" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required placeholder="+216 XX XXX XXX" />
              </label>
              <label className="text-sm font-medium">{isFrench ? "Date de naissance" : "تاريخ الولادة"}
                <Input className="mt-1" type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} required max={new Date().toISOString().slice(0, 10)} min="1900-01-01" />
              </label>
              <label className="text-sm font-medium">{isFrench ? "E-mail (facultatif)" : "البريد الإلكتروني (اختياري)"}
                <Input className="mt-1" type="email" inputMode="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} placeholder="client@exemple.com" />
              </label>
              <div className="sm:col-span-2 xl:col-span-4 space-y-2">
                <p className="text-sm font-semibold">{isFrench ? "Programmes de fidélité" : "برامج الوفاء"}</p>
                {programOptions.length ? programOptions.map((program) => (
                  <label key={program.id} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm hover:bg-muted/40">
                    <input type="checkbox" className="mt-1 size-4 accent-primary" checked={selectedProgramIds.includes(program.id)}
                      onChange={(event) => setSelectedProgramIds((current) => event.target.checked ? [...current, program.id] : current.filter((id) => id !== program.id))} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{program.name}</span>
                      <span className="block text-xs text-muted-foreground">{program.programType === "points" ? (isFrench ? program.pointsPerTnd + " point(s) par dinar" : program.pointsPerTnd + " نقطة لكل دينار") : (isFrench ? program.stampsTarget + " tampons pour la récompense" : program.stampsTarget + " طابع للمكافأة")}</span>
                      {program.description ? <span className="mt-1 block text-xs text-muted-foreground">{program.description}</span> : null}
                      {program.rewards.length ? <span className="mt-1 block text-xs text-muted-foreground">{isFrench ? "Récompenses : " : "المكافآت: "}{program.rewards.map((reward) => reward.name + " (" + (program.programType === "points" ? reward.pointsCost : reward.stampsCost) + ")").join(" · ")}</span> : null}
                    </span>
                  </label>
                )) : <p className="text-sm text-muted-foreground">{isFrench ? "Aucun programme n'accepte actuellement de nouveaux clients." : "ما فما حتى برنامج يقبل حرفاء جدد توّة."}</p>}
              </div>
              <div className="flex items-end sm:col-span-2 xl:col-span-4"><Button className="w-full" type="submit" disabled={isPending || selectedProgramIds.length === 0}><Plus aria-hidden="true" /> {isFrench ? "Créer le client et ses cartes" : "إنشاء الحريف وبطاقاتو"}</Button></div>
            </form>
            {feedback ? <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">{feedback}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      {showRewardCreation && showRewardForm && programType ? (
        <Card className="border-primary/30 shadow-sm">
          <CardHeader className="pb-3"><CardTitle className="text-lg">{isFrench ? "Créer une récompense" : "إنشاء مكافأة"}</CardTitle>
            <CardDescription>{isFrench ? "Définissez le coût de la récompense pour votre programme." : "حدّد كلفة المكافأة في برنامج الوفاء."}</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={handleCreateReward} className="grid gap-3 md:grid-cols-[1fr_1fr_140px_auto]">
              <label className="text-sm font-medium">{isFrench ? "Nom" : "الاسم"}
                <Input className="mt-1" value={rewardName} onChange={(event) => setRewardName(event.target.value)} maxLength={120} required placeholder={isFrench ? "Ex. Café offert" : "مثال: قهوة مجانية"} />
              </label>
              <label className="text-sm font-medium">{isFrench ? "Description" : "الوصف"}
                <Input className="mt-1" value={rewardDescription} onChange={(event) => setRewardDescription(event.target.value)} maxLength={240} />
              </label>
              <label className="text-sm font-medium">{isFrench ? "Coût" : "الكلفة"}
                <Input className="mt-1" type="number" min="1" max="1000000" step="1" value={rewardCost} onChange={(event) => setRewardCost(event.target.value)} required />
              </label>
              <div className="flex items-end"><Button className="w-full" type="submit" disabled={isPending || !Number.isSafeInteger(Number(rewardCost)) || Number(rewardCost) < 1}>{isFrench ? "Créer" : "إنشاء"}</Button></div>
            </form>
            {rewardFeedback ? <p aria-live="polite" className="mt-3 text-sm text-muted-foreground">{rewardFeedback}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.8fr)]">
        <Card className="min-w-0 shadow-sm">
          <CardHeader className="space-y-3 pb-3">
            <div className="flex items-center justify-between gap-3">
              <div><CardTitle className="text-lg">{isFrench ? "Tous les clients" : "كل الحرفاء"}</CardTitle>
                <CardDescription>{totalCustomers} {isFrench ? "client(s) inscrit(s)" : "حريف مسجّل"}</CardDescription></div>
              <Badge variant="outline">{filteredCustomers.length} {isFrench ? "sur cette page" : "في الصفحة"}</Badge>
            </div>
            <form onSubmit={handleCustomerSearch} className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="ps-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={isFrench ? "Rechercher par nom ou téléphone…" : "لوّج بالاسم أو الهاتف…"} />
              </div>
              <select aria-label={isFrench ? "Filtrer par statut" : "تصفية حسب الحالة"} className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="all">{isFrench ? "Tous les statuts" : "كل الحالات"}</option>
                <option value="active">{isFrench ? "Carte active" : "بطاقة نشيطة"}</option>
                <option value="blocked">{isFrench ? "Carte bloquée" : "بطاقة محظورة"}</option>
                <option value="inactive">{isFrench ? "Sans carte" : "بلا بطاقة"}</option>
              </select>
              <Button type="submit" variant="outline" disabled={isPending}>{isFrench ? "Rechercher" : "لوّج"}</Button>
            </form>
          </CardHeader>
          <CardContent className="p-0">
            {filteredCustomers.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <Sparkles aria-hidden="true" className="size-8 text-primary" />
                <p className="mt-3 font-medium">{isFrench ? "Aucun client trouvé" : "ما لقيناش حريف"}</p>
                <p className="mt-1 text-sm text-muted-foreground">{isFrench ? "Essayez un autre nom ou numéro." : "جرّب اسم أو رقم آخر."}</p>
              </div>
            ) : (
              <div className="divide-y">
                {filteredCustomers.map((customer) => (
                  <button type="button" key={customer.id} onClick={() => setSelectedId(customer.id)}
                    className={"flex w-full items-center justify-between gap-3 px-5 py-4 text-start transition-colors hover:bg-muted/60 " + (selectedCustomer?.id === customer.id ? "bg-primary/5" : "")}>
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold text-foreground">
                        {customer.fullName.trim().slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{customer.fullName}</span>
                        <span dir="ltr" className="mt-1 block text-start text-xs text-muted-foreground">{customer.phone}</span>
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant={customer.cardStatus === "active" ? "success" : customer.cardStatus === "blocked" ? "error" : "outline"}>
                        {customer.cardStatus === "active"
                          ? (isFrench ? "Active" : "نشطة")
                          : customer.cardStatus === "blocked"
                            ? (isFrench ? "Bloquée" : "محظورة")
                            : (isFrench ? "Sans carte" : "بلا بطاقة")}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{programType === "points" ? customer.pointsBalance + " pts" : customer.stampsBalance + " / " + stampsTarget}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
              <p className="text-xs text-muted-foreground">
                {totalCustomers === 0 ? (isFrench ? "Aucun client" : "ما فماش حرفاء") : `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, totalCustomers)} / ${totalCustomers}`}
              </p>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" disabled={currentPage <= 1} onClick={() => navigateCustomerPage(currentPage - 1)}>{isFrench ? "Précédent" : "السابق"}</Button>
                <Button type="button" size="sm" variant="outline" disabled={currentPage * pageSize >= totalCustomers} onClick={() => navigateCustomerPage(currentPage + 1)}>{isFrench ? "Suivant" : "التالي"}</Button>
              </div>
            </div>
          </CardContent>
        </Card>
        {selectedCustomer ? (
          <CustomerDetails key={selectedCustomer.id} customer={selectedCustomer} rewards={rewards} programType={programType} locale={locale} stampsTarget={stampsTarget} canUseScanner={canUseScanner} canUseRewards={canUseRewards} />
        ) : (
          <Card className="flex min-h-64 items-center justify-center shadow-sm">
            <CardContent className="text-center text-sm text-muted-foreground">{isFrench ? "Sélectionnez un client pour voir sa carte." : "اختار حريف باش تشوف بطاقتو."}</CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}
