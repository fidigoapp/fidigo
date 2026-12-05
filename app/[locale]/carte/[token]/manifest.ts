import type { MetadataRoute } from "next";

export default async function manifest({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}): Promise<MetadataRoute.Manifest> {
  const { locale, token } = await params;
  const cardPath = `/${locale}/carte/${token}`;

  return {
    id: cardPath,
    name: "Fidigo – Carte de fidélité",
    short_name: "Fidigo",
    description: "Retrouvez votre carte de fidélité Fidigo.",
    start_url: cardPath,
    scope: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#172554",
    orientation: "portrait",
    icons: [
      {
        src: "/logo-symbole-only.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
