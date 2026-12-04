"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import type { Locale } from "@/lib/i18n/config";

export function SuperAdminPasswordForm({ locale }: { locale: Locale }) {
  const isArabic = locale === "ar-TN";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setIsPending(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        setMessage(
          isArabic
            ? "البريد الإلكتروني أو كلمة العبور غير صحيحة، أو الحساب غير مفعّل."
            : "E-mail ou mot de passe incorrect, ou compte non autorisé.",
        );
        return;
      }

      router.replace(`/${locale}/super-admin`);
      router.refresh();
    } catch {
      setMessage(
        isArabic
          ? "تعذّر الاتصال. حاول مرة أخرى."
          : "Impossible de se connecter. Réessayez.",
      );
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card className="w-full max-w-md shadow-[0_12px_40px_rgb(11_28_48_/_0.08)]">
      <CardHeader className="space-y-3 p-6 sm:p-8">
        <span className="grid size-12 place-items-center rounded-xl bg-primary-container text-primary">
          <ShieldCheck aria-hidden="true" className="size-6" />
        </span>
        <div className="space-y-1">
          <CardTitle className="text-2xl">
            {isArabic ? "دخول المسؤول" : "Connexion administrateur"}
          </CardTitle>
          <CardDescription>
            {isArabic
              ? "استعمل البريد الإلكتروني وكلمة العبور متاعك."
              : "Connectez-vous avec votre adresse e-mail et votre mot de passe."}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="px-6 pb-6 sm:px-8 sm:pb-8">
        <form className="space-y-4" onSubmit={signIn}>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="admin-email">
              {isArabic ? "البريد الإلكتروني" : "Adresse e-mail"}
            </label>
            <Input
              autoComplete="username"
              autoFocus
              dir="ltr"
              id="admin-email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="admin@fidigo.app"
              required
              type="email"
              value={email}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="admin-password">
              {isArabic ? "كلمة العبور" : "Mot de passe"}
            </label>
            <div className="relative">
              <LockKeyhole
                aria-hidden="true"
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-text"
              />
              <Input
                autoComplete="current-password"
                className="pl-9"
                dir="ltr"
                id="admin-password"
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </div>
          </div>
          {message ? (
            <p aria-live="polite" className="text-sm text-error">
              {message}
            </p>
          ) : null}
          <Button className="w-full" disabled={isPending} type="submit">
            {isPending ? (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            ) : null}
            {isPending
              ? isArabic
                ? "جاري الدخول..."
                : "Connexion..."
              : isArabic
                ? "دخول"
                : "Se connecter"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
