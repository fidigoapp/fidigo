# Dépannage du build et déploiement Vercel

## Erreurs TypeScript de compilation

Si Vercel affiche `Failed to type check` après `Compiled successfully`, le code Next.js a été compilé mais TypeScript a détecté des incompatibilités qui empêchent le déploiement.

Correctifs appliqués sur la branche `feat/commercial-offer-usage-limits-and-onboarding` le 6 décembre 2026 :

- La déclaration locale du module `qrcode` accepte désormais les options de couleur `color.dark` et `color.light`, utilisées par les QR codes de la carte client, de l'aperçu client et du QR d'inscription.
- L'aperçu de l'espace client utilise le type de langue centralisé `Locale` (`fr` ou `ar-TN`) au lieu d'un type incompatible (`fr` ou `ar`).
- Les badges de statut utilisent la variante `error` prise en charge par le composant Badge. La variante `destructive` reste réservée aux composants Button qui la prennent en charge.
- La propriété facultative `canUseRewards` est déclarée dans les propriétés de `MerchantCustomers`, car elle contrôle l'affichage des actions de récompense.

## Vérification avant production

- Ces modifications sont enregistrées sur la branche de fonctionnalité, pas directement sur `main`.
- Aucun build local, test automatisé ou déploiement Vercel n'a été exécuté depuis cet environnement.
- Après publication de la branche, consulter le déploiement Preview Vercel et vérifier le nouveau journal de build.
- Ne pas promouvoir en production ni fusionner dans `main` avant que le build et les tests fonctionnels soient validés.

## Edge Functions Supabase et TypeScript Next.js

Les fichiers de `supabase/functions/**` s'exécutent dans le runtime Deno de Supabase Edge Functions. Ils utilisent les imports `npm:` et l'objet global `Deno`, qui ne font pas partie de l'environnement TypeScript du build Next.js sur Vercel.

Le `tsconfig.json` exclut donc `supabase/functions` du contrôle TypeScript Next.js. Cela ne désactive pas le contrôle des fichiers de l'application. Les Edge Functions doivent être contrôlées séparément avec Deno (par exemple `deno check supabase/functions/send-push-campaign/index.ts`) et déployées avec la CLI Supabase.

Les résultats de RPC et les tableaux issus de branches de requêtes conditionnelles sont explicitement typés dans `get-merchant-dashboard-data.ts` afin d'éviter les types `{}` et `never[]` lors du build.

## Statistiques des campagnes : résultat RPC

Le résultat de `merchant_get_marketing_stats` peut être inféré comme `{}` par les types Supabase si la fonction RPC n'est pas présente dans les types générés. La route merchant convertit donc explicitement le résultat non nul vers le contrat attendu : `active_subscriptions`, `total_campaigns` et `total_delivered`. Le rendu continue à accepter `null` lorsque les statistiques ne sont pas disponibles.

## Prérendu de la page « abonnement requis »

Next.js peut refuser le prérendu de `/[locale]/abonnement-requis` lorsque la page asynchrone lit `params` sans frontière Suspense. La page conserve son contenu, mais le composant qui attend les paramètres de langue est maintenant rendu à l'intérieur d'un `<Suspense>` avec un fallback léger. Cela permet à Next.js de traiter cet accès dynamique dans la frontière prévue.

## Correction générale du prérendu dynamique des routes localisées

Audit effectué sur toutes les pages `app/**/page.tsx` et les layouts du segment `app/[locale]` de la branche. Les pages localisées sont désormais enveloppées dans une frontière `<Suspense>` commune au niveau de `app/[locale]/layout.tsx`. Cette frontière couvre les accès dynamiques effectués par les pages descendantes, notamment `params`, `searchParams`, `connection()` et les lectures serveur qui suspendent le rendu.

Les routes qui possédaient déjà leur propre frontière Suspense la conservent : elles gardent ainsi leurs fallbacks spécifiques. Le fallback global sert de filet de sécurité cohérent pour les autres pages localisées, au lieu de corriger uniquement la première URL signalée par le build.

L'audit des pages localisées a notamment identifié `/espace-client` et `/inscription/[slug]` comme pages sans frontière Suspense locale ; elles sont maintenant couvertes par la frontière commune. La page racine `app/page.tsx` n'est pas dans le segment `[locale]` et reste indépendante.

Cette correction a été enregistrée sur la branche de fonctionnalité. Le build Vercel doit confirmer que la stratégie satisfait le prérendu Next.js dans l'environnement de production.
