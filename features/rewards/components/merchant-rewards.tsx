"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Gift, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createRewardAction } from "@/features/rewards/actions/create-reward";
import type { Locale } from "@/lib/i18n/config";

type Reward = {
  id: string;
  name: string;
  description: string | null;
  pointsCost: number | null;
  stampsCost: number | null;
};

export function MerchantRewards({
  locale,
  programType,
  rewards,
}: {
  locale: Locale;
  programType: "points" | "stamps" | null;
  rewards: Reward[];
}) {
  const isFrench = locale === "fr";
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [cost, setCost] = useState("10");
  const [feedback, setFeedback] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createRewardAction({ name, description, cost: Number(cost) });
      setFeedback(result.message);
      if (result.success) {
        setName("");
        setDescription("");
        setCost("10");
        router.refresh();
      }
    });
  }

  return (
    <section className="space-y-5">
      <div>
        <p className="text-sm font-medium text-primary">{isFrench ? "Fidélisation" : "الوفاء"}</p>
        <h1 className="mt-1 font-heading text-2xl font-semibold">{isFrench ? "Récompenses" : "المكافآت"}</h1>
        <p className="mt-1 text-sm text-secondary-text">{isFrench ? "Créez et gérez les avantages proposés à vos clients." : "أنشئ وسيّر المكافآت اللي تقدّمها للحرفاء."}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Plus className="size-5" />{isFrench ? "Créer une récompense" : "إنشاء مكافأة"}</CardTitle>
          <CardDescription>{isFrench ? "Le coût est exprimé dans l’unité de votre programme actif." : "الكلفة حسب نوع برنامج الوفاء النشيط."}</CardDescription>
        </CardHeader>
        <CardContent>
          {programType ? (
            <form onSubmit={submit} className="grid gap-3 md:grid-cols-[1fr_1fr_140px_auto]">
              <label className="text-sm font-medium">{isFrench ? "Nom" : "الاسم"}<Input className="mt-1" value={name} onChange={e => setName(e.target.value)} maxLength={120} required /></label>
              <label className="text-sm font-medium">{isFrench ? "Description" : "الوصف"}<Input className="mt-1" value={description} onChange={e => setDescription(e.target.value)} maxLength={240} /></label>
              <label className="text-sm font-medium">{isFrench ? "Coût" : "الكلفة"}<Input className="mt-1" type="number" min="1" max="1000000" step="1" value={cost} onChange={e => setCost(e.target.value)} required /></label>
              <div className="flex items-end"><Button className="w-full" disabled={isPending || !Number.isSafeInteger(Number(cost)) || Number(cost) < 1}><Plus className="size-4" />{isFrench ? "Créer" : "إنشاء"}</Button></div>
              {feedback ? <p aria-live="polite" className="text-sm text-secondary-text md:col-span-4">{feedback}</p> : null}
            </form>
          ) : <p className="text-sm text-secondary-text">{isFrench ? "Activez d’abord un programme de fidélité pour créer des récompenses." : "فعّل برنامج وفاء قبل ما تنشئ مكافآت."}</p>}
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rewards.map(reward => (
          <Card key={reward.id}>
            <CardContent className="flex items-start gap-3 p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-container text-primary"><Gift className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{reward.name}</p>
                {reward.description ? <p className="mt-1 text-sm text-secondary-text">{reward.description}</p> : null}
                <Badge className="mt-3" variant="outline">{programType === "points" ? reward.pointsCost + " points" : reward.stampsCost + " tampons"}</Badge>
              </div>
            </CardContent>
          </Card>
        ))}
        {rewards.length === 0 ? <Card className="sm:col-span-2 xl:col-span-3"><CardContent className="py-10 text-center text-sm text-secondary-text">{isFrench ? "Aucune récompense créée pour le moment." : "ما فماش مكافآت توّة."}</CardContent></Card> : null}
      </div>
    </section>
  );
}
