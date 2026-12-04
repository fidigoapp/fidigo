"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Gift, Pencil, Plus, Power, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createRewardAction } from "@/features/rewards/actions/create-reward";
import { deleteRewardAction, updateRewardAction } from "@/features/rewards/actions/manage-reward";
import type { Locale } from "@/lib/i18n/config";

type Reward = {
  id: string;
  name: string;
  description: string | null;
  pointsCost: number | null;
  stampsCost: number | null;
  isActive: boolean;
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCost, setEditCost] = useState("10");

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

  function beginEdit(reward: Reward) {
    setEditingId(reward.id);
    setEditName(reward.name);
    setEditDescription(reward.description ?? "");
    setEditCost(String(programType === "points" ? reward.pointsCost ?? 10 : reward.stampsCost ?? 10));
    setFeedback("");
  }

  function saveEdit(reward: Reward) {
    startTransition(async () => {
      const result = await updateRewardAction({
        id: reward.id,
        name: editName,
        description: editDescription,
        cost: Number(editCost),
        isActive: reward.isActive,
      });
      setFeedback(result.message);
      if (result.success) {
        setEditingId(null);
        router.refresh();
      }
    });
  }

  function toggleStatus(reward: Reward) {
    startTransition(async () => {
      const result = await updateRewardAction({
        id: reward.id,
        name: reward.name,
        description: reward.description ?? "",
        cost: programType === "points" ? reward.pointsCost ?? 1 : reward.stampsCost ?? 1,
        isActive: !reward.isActive,
      });
      setFeedback(result.message);
      if (result.success) router.refresh();
    });
  }

  function removeReward(reward: Reward) {
    if (!window.confirm(isFrench
      ? `Supprimer définitivement « ${reward.name} » ? Cette action est impossible si elle a déjà été utilisée.`
      : `حذف المكافأة « ${reward.name} » نهائياً؟`)) return;

    startTransition(async () => {
      const result = await deleteRewardAction(reward.id);
      setFeedback(result.message);
      if (result.success) router.refresh();
    });
  }

  return (
    <section className="space-y-5">
      <div>
        <p className="text-sm font-medium text-primary">{isFrench ? "Fidélisation" : "الوفاء"}</p>
        <h1 className="mt-1 font-heading text-2xl font-semibold">{isFrench ? "Récompenses" : "المكافآت"}</h1>
        <p className="mt-1 text-sm text-secondary-text">{isFrench ? "Créez, modifiez et contrôlez les avantages proposés à vos clients." : "أنشئ وعدّل وسيّر المكافآت اللي تقدّمها للحرفاء."}</p>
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
            </form>
          ) : <p className="text-sm text-secondary-text">{isFrench ? "Activez d’abord un programme de fidélité pour créer des récompenses." : "فعّل برنامج وفاء قبل ما تنشئ مكافآت."}</p>}
        </CardContent>
      </Card>

      {feedback ? <p aria-live="polite" className="text-sm text-secondary-text">{feedback}</p> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rewards.map(reward => (
          <Card key={reward.id} className={!reward.isActive ? "opacity-75" : undefined}>
            <CardContent className="space-y-4 p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-container text-primary"><Gift className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{reward.name}</p>
                    <Badge variant={reward.isActive ? "success" : "outline"}>{reward.isActive ? (isFrench ? "Active" : "نشطة") : (isFrench ? "Désactivée" : "متوقفة")}</Badge>
                  </div>
                  {reward.description ? <p className="mt-1 text-sm text-secondary-text">{reward.description}</p> : null}
                  <Badge className="mt-3" variant="outline">{programType === "points" ? reward.pointsCost + " points" : reward.stampsCost + " tampons"}</Badge>
                </div>
              </div>

              {editingId === reward.id ? (
                <div className="grid gap-2 border-t pt-3">
                  <label className="text-xs font-medium">{isFrench ? "Nom" : "الاسم"}<Input className="mt-1" value={editName} onChange={e => setEditName(e.target.value)} maxLength={120} /></label>
                  <label className="text-xs font-medium">{isFrench ? "Description" : "الوصف"}<Input className="mt-1" value={editDescription} onChange={e => setEditDescription(e.target.value)} maxLength={240} /></label>
                  <label className="text-xs font-medium">{isFrench ? "Coût" : "الكلفة"}<Input className="mt-1" type="number" min="1" max="1000000" step="1" value={editCost} onChange={e => setEditCost(e.target.value)} /></label>
                  <div className="flex gap-2">
                    <Button size="sm" disabled={isPending || !editName.trim() || !Number.isSafeInteger(Number(editCost)) || Number(editCost) < 1} onClick={() => saveEdit(reward)}>{isFrench ? "Enregistrer" : "حفظ"}</Button>
                    <Button size="sm" variant="outline" disabled={isPending} onClick={() => setEditingId(null)}><X className="size-4" />{isFrench ? "Annuler" : "إلغاء"}</Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 border-t pt-3">
                  <Button size="sm" variant="outline" disabled={isPending} onClick={() => beginEdit(reward)}><Pencil className="size-4" />{isFrench ? "Modifier" : "تعديل"}</Button>
                  <Button size="sm" variant="outline" disabled={isPending} onClick={() => toggleStatus(reward)}><Power className="size-4" />{reward.isActive ? (isFrench ? "Désactiver" : "إيقاف") : (isFrench ? "Activer" : "تفعيل")}</Button>
                  <Button size="sm" variant="destructive" disabled={isPending} onClick={() => removeReward(reward)}><Trash2 className="size-4" />{isFrench ? "Supprimer" : "حذف"}</Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
        {rewards.length === 0 ? <Card className="sm:col-span-2 xl:col-span-3"><CardContent className="py-10 text-center text-sm text-secondary-text">{isFrench ? "Aucune récompense créée pour le moment." : "ما فماش مكافآت توّة."}</CardContent></Card> : null}
      </div>
    </section>
  );
}
