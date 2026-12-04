"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

export function SignOutButton({ locale, redirectTo }: { locale: Locale; redirectTo?: string }) {
  const router = useRouter();
  const t = getDictionary(locale);
  const [isPending, setIsPending] = useState(false);

  async function signOut() {
    setIsPending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();

      if (!error) {
        router.replace(redirectTo ?? `/${locale}/login`);
        router.refresh();
      }
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button
      aria-label={t.signOut}
      disabled={isPending}
      onClick={signOut}
      size="sm"
      variant="ghost"
    >
      {isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <LogOut aria-hidden="true" />}
      <span className="hidden sm:inline">{t.signOut}</span>
    </Button>
  );
}
