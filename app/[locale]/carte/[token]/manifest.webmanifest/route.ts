import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isLocale } from "@/lib/i18n/config";

type RouteProps = { params: Promise<{ locale: string; token: string }> };

export async function GET(_request: NextRequest, { params }: RouteProps) {
  const { locale, token } = await params;
  if (!isLocale(locale) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_get_loyalty_card", { p_public_token: token });
  if (error || !data || typeof data !== "object") {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const profile = data as { tenantName?: unknown; logoUrl?: unknown; settings?: unknown };
  const merchantName = typeof profile.tenantName === "string" && profile.tenantName.trim()
    ? profile.tenantName.trim()
    : "Commerce";
  const logoUrl = typeof profile.logoUrl === "string" && /^https:\/\//i.test(profile.logoUrl)
    ? profile.logoUrl
    : "/logo-symbole-only.svg";
  const origin = new URL(_request.url).origin;
  const cardPath = `/${locale}/carte/${token}`;
  const manifest = {
    id: cardPath,
    name: `${merchantName} – Carte de fidélité`,
    short_name: merchantName.slice(0, 12),
    description: `Votre carte de fidélité chez ${merchantName}.`,
    start_url: `${cardPath}?source=homescreen`,
    scope: `/${locale}/carte/`,
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#172554",
    orientation: "portrait",
    icons: [
      { src: logoUrl, sizes: "192x192", type: logoUrl.endsWith(".svg") ? "image/svg+xml" : "image/png", purpose: "any" },
      { src: logoUrl, sizes: "512x512", type: logoUrl.endsWith(".svg") ? "image/svg+xml" : "image/png", purpose: "any" },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Access-Control-Allow-Origin": origin,
    },
  });
}
