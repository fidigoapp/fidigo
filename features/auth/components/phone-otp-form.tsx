"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

type PhoneOtpFormProps = {
  locale: Locale;
  audience?: "merchant" | "platform-admin";
};

type FormStep = "phone" | "otp";

function toTunisianPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 8) return `+216${digits}`;
  if (digits.length === 11 && digits.startsWith("216")) return `+${digits}`;
  return null;
}

export function PhoneOtpForm({ locale, audience = "merchant" }: PhoneOtpFormProps) {
  const t = getDictionary(locale);
  const isPlatformAdmin = audience === "platform-admin";
  const shouldCreateUser = !isPlatformAdmin;
  const destination = isPlatformAdmin ? `/${locale}/super-admin` : `/${locale}`;
  const copy = isPlatformAdmin
    ? locale === "ar-TN"
      ? { title: "دخول Super Admin", description: "الدخول مخصّص للمسؤولين المصرّح لهم فقط.", otpTitle: "ثبّت هويتك", otpDescription: "اكتب الكود اللي وصلك في SMS.", phoneLabel: "رقم هاتف المسؤول", send: "ابعث كود الدخول", sending: "قاعدين نبعثوا في الكود…", verify: "تثبّت وادخل", verifying: "قاعدين نتثبّتوا…" }
      : { title: "Connexion Super Admin", description: "Accès réservé aux administrateurs de la plateforme déjà autorisés.", otpTitle: "Vérifiez votre identité", otpDescription: "Saisissez le code à 6 chiffres reçu par SMS.", phoneLabel: "Téléphone administrateur", send: "Recevoir le code sécurisé", sending: "Envoi du code…", verify: "Vérifier et accéder", verifying: "Vérification…" }
    : null;
  const router = useRouter();
  const [step, setStep] = useState<FormStep>("phone");
  const [phoneInput, setPhoneInput] = useState("");
  const [phone, setPhone] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [isPending, setIsPending] = useState(false);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const normalizedPhone = toTunisianPhone(phoneInput);
    if (!normalizedPhone) {
      setMessage(t.phoneInvalid);
      return;
    }

    setIsPending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        phone: normalizedPhone,
        options: { shouldCreateUser },
      });

      if (error) {
        setMessage(t.otpSendError);
        return;
      }

      setPhone(normalizedPhone);
      setStep("otp");
    } catch {
      setMessage(t.authUnavailable);
    } finally {
      setIsPending(false);
    }
  }

  async function resendCode() {
    setMessage("");
    setIsPending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        phone,
        options: { shouldCreateUser: true },
      });
      setMessage(error ? t.otpSendError : t.codeResent);
    } catch {
      setMessage(t.authUnavailable);
    } finally {
      setIsPending(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (!/^\d{6}$/.test(token)) {
      setMessage(t.otpInvalid);
      return;
    }

    setIsPending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.verifyOtp({
        phone,
        token,
        type: "sms",
      });

      if (error) {
        setMessage(t.otpVerifyError);
        return;
      }

      router.replace(destination);
      router.refresh();
    } catch {
      setMessage(t.authUnavailable);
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
          <CardTitle className="text-2xl">{step === "phone" ? (copy?.title ?? t.loginTitle) : (copy?.otpTitle ?? t.otpTitle)}</CardTitle>
          <CardDescription>
            {step === "phone" ? (copy?.description ?? t.loginDescription) : (copy?.otpDescription ?? t.otpDescription)}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="px-6 pb-6 sm:px-8 sm:pb-8">
        {step === "phone" ? (
          <form className="space-y-4" onSubmit={requestCode}>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="phone-input">{copy?.phoneLabel ?? t.phoneLabel}</label>
              <div className="flex gap-2" dir="ltr">
                <span className="inline-flex h-10 shrink-0 items-center rounded-lg border border-input bg-muted px-3 text-sm font-medium text-secondary-text">+216</span>
                <Input
                  autoComplete="tel-national"
                  autoFocus
                  className="min-w-0"
                  dir="ltr"
                  id="phone-input"
                  inputMode="tel"
                  maxLength={14}
                  onChange={(event) => setPhoneInput(event.target.value)}
                  placeholder="20 123 456"
                  required
                  value={phoneInput}
                />
              </div>
              <p className="text-xs text-secondary-text">{t.phoneHint}</p>
            </div>
            {message ? <p aria-live="polite" className="text-sm text-error">{message}</p> : null}
            <Button className="w-full" disabled={isPending} type="submit">
              {isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
              {isPending ? (copy?.sending ?? t.sendingCode) : (copy?.send ?? t.sendCode)}
            </Button>
          </form>
        ) : (
          <form className="space-y-4" onSubmit={verifyCode}>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="merchant-otp">{t.otpLabel}</label>
              <Input
                autoComplete="one-time-code"
                autoFocus
                dir="ltr"
                id="phone-otp"
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => setToken(event.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                required
                value={token}
              />
              <p className="text-xs text-secondary-text" dir="ltr">{t.codeSentTo} {phone}</p>
            </div>
            {message ? <p aria-live="polite" className="text-sm text-error">{message}</p> : null}
            <Button className="w-full" disabled={isPending || token.length !== 6} type="submit">
              {isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
              {isPending ? (copy?.verifying ?? t.verifyingCode) : (copy?.verify ?? t.verifyAndContinue)}
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                className="px-0"
                disabled={isPending}
                onClick={() => {
                  setStep("phone");
                  setToken("");
                  setMessage("");
                }}
                type="button"
                variant="ghost"
              >
                {locale === "ar-TN" ? <ArrowRight aria-hidden="true" /> : <ArrowLeft aria-hidden="true" />}
                {t.changePhone}
              </Button>
              <Button
                className="px-0"
                disabled={isPending}
                onClick={resendCode}
                type="button"
                variant="ghost"
              >
                {t.resendCode}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
