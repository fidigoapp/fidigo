"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Gift, Plus, Sparkles, Stamp, Coins } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createCustomerAction } from "@/features/customers/actions/create-customer";
import { createRewardAction } from "@/features/rewards/actions/create-reward";
import {
  addPointsAction,
  addStampAction,
  redeemRewardAction,
} from "@/features/transactions/actions/loyalty-operations";

type Customer = {
  id: string;
  fullName: string;
  phone: string;
  cardId: string | null;
  pointsBalance: number;
  stampsBalance: number;
  cardStatus: string | null;
};

type Reward = {
  id: string;
  name: string;
  description: string | null;
  pointsCost: number | null;
  stampsCost: number | null;
};

type MerchantCustomersProps = {
  locale: "fr" | "ar-TN";
  programType: "points" | "stamps" | null;
  stampsTarget: number;
  customers: Customer[];
  rewards: Reward[];
};

function CustomerCardRow({
  customer,
  rewards,
  programType,
  locale,
  stampsTarget,
}: {
  customer: Customer;
  rewards: Reward[];
  programType: "points" | "stamps" | null;
  locale: "fr" | "ar-TN";
  stampsTarget: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [points, setPoints] = useState("10");
  const [rewardId, setRewardId] = useState("");
  const [feedback, setFeedback] = useState("");
  const isFrench = locale === "fr";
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
    <Card className="min-w-0">
      <CardHeader className="gap-1 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <CardTitle className="truncate">{customer.fullName}</CardTitle>
            <CardDescription dir="ltr" className="mt-1 text-start">{customer.phone}</CardDescription>
          </div>
          <Badge variant={customer.cardStatus === "active" ? "success" : "outline"}>
            {customer.cardStatus === "active" ? (isFrench ? "Carte active" : "بطاقة نشيطة") : (isFrench ? "Sans carte active" : "ما فماش بطاقة نشيطة")}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-muted p-3">
            <p className="text-xs text-secondary-text">{isFrench ? "Points" : "النقاط"}</p>
            <p dir="ltr" className="mt-1 text-2xl font-semibold">{customer.pointsBalance}</p>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <p className="text-xs text-secondary-text">{isFrench ? "Tampons" : "الطوابع"}</p>
            <p dir="ltr" className="mt-1 text-2xl font-semibold">{customer.stampsBalance} <span className="text-sm font-normal text-secondary-text">/ {stampsTarget}</span></p>
          </div>
        </div>

        {customer.cardId && customer.cardStatus === "active" && programType ? (
          <div className="space-y-3 border-t border-border pt-3">
            {programType === "points" ? (
              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1 text-xs font-medium">
                  {isFrench ? "Points à créditer" : "النقاط اللي باش تزيدها"}
                  <Input
                    className="mt-1"
                    type="number"
                    min="1"
                    max="1000000"
                    step="1"
                    value={points}
                    onChange={(event) => setPoints(event.target.value)}
                    disabled={isPending}
                  />
                </label>
                <Button
                  type="button"
                  disabled={isPending || !Number.isSafeInteger(Number(points)) || Number(points) < 1}
                  onClick={() => runOperation(() => addPointsAction({ loyaltyCardId: customer.cardId!, points: Number(points) }))}
                >
                  <Coins aria-hidden="true" />
                  {isFrench ? "Ajouter" : "زيد"}
                </Button>
              </div>
            ) : (
              <Button
                className="w-full"
                type="button"
                disabled={isPending}
                onClick={() => runOperation(() => addStampAction({ loyaltyCardId: customer.cardId! }))}
              >
                <Stamp aria-hidden="true" />
                {isFrench ? "Ajouter un tampon" : "زيد طابع"}
              </Button>
            )}

            <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1 text-xs font-medium">
                {isFrench ? "Récompense à échanger" : "المكافأة"}
                <select
                  className="mt-1 h-10 w-full rounded-[8px] border border-input bg-card px-3 text-sm text-foreground"
                  value={rewardId}
                  onChange={(event) => setRewardId(event.target.value)}
                  disabled={isPending || availableRewards.length === 0}
                >
                  <option value="">{isFrench ? "Choisir une récompense" : "اختار مكافأة"}</option>
                  {availableRewards.map((reward) => (
                    <option key={reward.id} value={reward.id}>
                      {reward.name} · {programType === "points" ? reward.pointsCost : reward.stampsCost} {programType === "points" ? (isFrench ? "points" : "نقاط") : (isFrench ? "tampons" : "طوابع")}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={isPending || !rewardId}
                onClick={() => runOperation(() => redeemRewardAction({ loyaltyCardId: customer.cardId!, rewardId }))}
              >
                <Gift aria-hidden="true" />
                {isFrench ? "Échanger" : "بدّل"}
              </Button>
            </div>
            {availableRewards.length === 0 ? (
              <p className="text-xs text-secondary-text">
                {isFrench ? "Aucune récompense active pour ce programme." : "ما فماش مكافآت مفعّلة للبرنامج هذا."}
              </p>
            ) : null}
          </div>
        ) : null}

        {feedback ? (
          <p aria-live="polite" className="rounded-lg bg-muted px-3 py-2 text-xs text-secondary-text">{feedback}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function MerchantCustomers({
  locale,
  programType,
  stampsTarget,
  customers,
  rewards,
}: MerchantCustomersProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [feedback, setFeedback] = useState("");
  const [rewardName, setRewardName] = useState("");
  const [rewardDescription, setRewardDescription] = useState("");
  const [rewardCost, setRewardCost] = useState("10");
  const [rewardFeedback, setRewardFeedback] = useState("");
  const isFrench = locale === "fr";

  function handleCreateReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createRewardAction({
        name: rewardName,
        description: rewardDescription,
        cost: Number(rewardCost),
      });
      setRewardFeedback(result.message);
      if (result.success) {
        setRewardName("");
        setRewardDescription("");
        router.refresh();
      }
    });
  }

  function handleCreateCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createCustomerAction({ fullName, phone });
      setFeedback(result.message);
      if (result.success) {
        setFullName("");
        setPhone("");
        router.refresh();
      }
    });
  }

  return (
    <section id="customers" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">{isFrench ? "Fidélité clients" : "وفاء الحرفاء"}</p>
          <h2 className="mt-1 font-heading text-2xl font-semibold">
            {isFrench ? "Clients et cartes" : "الحرفاء والبطاقات"}
          </h2>
          <p className="mt-1 text-sm text-secondary-text">
            {isFrench ? "Ajoutez un client puis gérez sa carte depuis cet espace." : "زيد حريف وبعد سيّر بطاقة الوفاء متاعو من هنا."}
          </p>
        </div>
        <Badge variant="outline">{customers.length} {isFrench ? "clients affichés" : "حريف ظاهرين"}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus aria-hidden="true" className="size-4" />
            {isFrench ? "Créer une carte client" : "إنشاء بطاقة حريف"}
          </CardTitle>
          <CardDescription>
            {isFrench ? "Le client sera ajouté à votre commerce et recevra automatiquement une carte liée à votre programme actif." : "الحريف يتزاد للمحل متاعك وتتصنعله بطاقة مربوطة ببرنامج الوفاء النشيط."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateCustomer} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <label className="text-xs font-medium">
              {isFrench ? "Nom complet" : "الاسم الكامل"}
              <Input className="mt-1" value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength={120} required placeholder={isFrench ? "Ex. Amine Ben Ali" : "مثال: أمين بن علي"} />
            </label>
            <label className="text-xs font-medium">
              {isFrench ? "Téléphone tunisien" : "رقم التليفون"}
              <Input className="mt-1" dir="ltr" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required placeholder="XX XXX XXX" />
            </label>
            <div className="flex items-end">
              <Button className="w-full sm:w-auto" type="submit" disabled={isPending}>
                <Plus aria-hidden="true" />
                {isFrench ? "Créer la carte" : "اصنع البطاقة"}
              </Button>
            </div>
          </form>
          {feedback ? <p aria-live="polite" className="mt-3 text-sm text-secondary-text">{feedback}</p> : null}
        </CardContent>
      </Card>

      {programType ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gift aria-hidden="true" className="size-4" />
              {isFrench ? "Créer une récompense" : "إنشاء مكافأة"}
            </CardTitle>
            <CardDescription>
              {isFrench
                ? `Définissez le coût en ${programType === "points" ? "points" : "tampons"} pour votre programme.`
                : `حدّد الكلفة بـ${programType === "points" ? "النقاط" : "الطوابع"} لبرنامج الوفاء.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateReward} className="grid gap-3 sm:grid-cols-[1fr_1fr_140px_auto]">
              <label className="text-xs font-medium">
                {isFrench ? "Nom de la récompense" : "اسم المكافأة"}
                <Input className="mt-1" value={rewardName} onChange={(event) => setRewardName(event.target.value)} maxLength={120} required placeholder={isFrench ? "Ex. Café offert" : "مثال: قهوة ببلاش"} />
              </label>
              <label className="text-xs font-medium">
                {isFrench ? "Description (facultatif)" : "الوصف (اختياري)"}
                <Input className="mt-1" value={rewardDescription} onChange={(event) => setRewardDescription(event.target.value)} maxLength={240} placeholder={isFrench ? "Détail de la récompense" : "تفاصيل المكافأة"} />
              </label>
              <label className="text-xs font-medium">
                {isFrench ? "Coût" : "الكلفة"}
                <Input className="mt-1" type="number" min="1" max="1000000" step="1" value={rewardCost} onChange={(event) => setRewardCost(event.target.value)} required />
              </label>
              <div className="flex items-end">
                <Button className="w-full sm:w-auto" type="submit" disabled={isPending || !Number.isSafeInteger(Number(rewardCost)) || Number(rewardCost) < 1}>
                  {isFrench ? "Créer" : "إنشاء"}
                </Button>
              </div>
            </form>
            {rewardFeedback ? <p aria-live="polite" className="mt-3 text-sm text-secondary-text">{rewardFeedback}</p> : null}
          </CardContent>
        </Card>
      ) : null}

      {customers.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-10 text-center">
            <Sparkles aria-hidden="true" className="size-8 text-primary" />
            <p className="mt-3 font-medium">{isFrench ? "Aucun client pour le moment" : "ما فما حتى حريف توّة"}</p>
            <p className="mt-1 text-sm text-secondary-text">{isFrench ? "Créez votre première carte avec le formulaire ci-dessus." : "اصنع أول بطاقة من الفورم اللي فوق."}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {customers.map((customer) => (
            <CustomerCardRow
              key={customer.id}
              customer={customer}
              rewards={rewards}
              programType={programType}
              locale={locale}
              stampsTarget={stampsTarget}
            />
          ))}
        </div>
      )}
    </section>
  );
}
