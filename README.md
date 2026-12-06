# Fidigo.app

Fidigo est une plateforme SaaS de fidélité digitale pour les commerces en Tunisie. Les clients rejoignent un programme et consultent leur carte depuis un navigateur, grâce à un QR code, sans application native à installer.

## Fonctionnalités

### Espace commerçant
- Programme de fidélité à points ou à tampons.
- Gestion des clients et des cartes digitales.
- Inscription client par QR code et ajout manuel selon les droits de l'offre.
- Scanner QR, attribution de points/tampons et utilisation de récompenses.
- Historique des opérations.
- Personnalisation de la marque, de la carte et du parcours d'inscription.
- Centre d’aide privé avec recherche, catégories et articles pour les commerçants connectés.
- Accès aux fonctionnalités selon l'offre attribuée.

### Espace client
- Inscription depuis le QR du commerce.
- Carte digitale avec QR personnel, solde et progression.
- Récompenses et expérience web installable sur l'écran d'accueil des appareils compatibles.

### Super Admin
- Gestion et consultation des commerces.
- Activation, suspension et accès temporaire de support.
- Catalogue d'offres standard et personnalisées.
- Affectation d'une offre avec périodicité et date de début.
- Factures internes et suivi des paiements manuels (espèces et virement).
- Journalisation des opérations administratives sensibles.
- Gestion du Centre d’aide : catégories, articles, brouillons et publication.

## Stack technique

- Next.js 16.5.0, React 19.3.1, TypeScript
- Tailwind CSS 4 et composants UI
- Supabase Auth, PostgreSQL, Row Level Security et fonctions RPC
- Vercel
- qrcode et html5-qrcode
- Français et arabe tunisien (RTL)

## Démarrage local

Prérequis : Node.js compatible avec Next.js 16 et un projet Supabase.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Configurer uniquement les variables publiques attendues par l'application dans .env.local. Ne jamais exposer une clé Supabase service_role dans le navigateur ou dans une variable NEXT_PUBLIC_*.

Commandes disponibles :

```bash
npm run dev
npm run build
npm run lint
npm run start
```

## Base de données

Les migrations sont versionnées dans supabase/migrations/. Elles doivent être exécutées explicitement dans le bon projet Supabase, dans l'ordre et une seule fois chacune. Une fusion GitHub ne lance pas une migration SQL.

Consulter :
- [Guide des migrations](docs/database-migrations.md)
- [Guide de la base Supabase](supabase/README.md)

## Documentation produit

- [Index de la documentation](docs/README.md)
- [Documentation fonctionnelle et état réel des fonctionnalités](docs/product-functional-spec.md)
- [Guide du Centre d’aide](docs/help-center-guide.md)
- [Corpus initial des articles d’aide](docs/help-center-content.md)
- [Guide Super Admin : offres, abonnements et paiements](docs/super-admin-commercial-guide.md)
- [Prompt Stitch : refonte UX Super Admin](docs/stitch-super-admin-ux-prompt.md)
- [État d'avancement et roadmap](docs/roadmap.md)
- [Architecture technique](docs/architecture.md)
- [Accès Super Admin](docs/super-admin-access.md)

Le cahier des charges v2.0 partagé avec le projet reste la référence des besoins et du périmètre initial. La documentation fonctionnelle décrit séparément ce qui est présent dans le code, ce qui doit être migré, ce qui reste à tester et ce qui n'est pas encore disponible.

## Limites fonctionnelles à connaître

- Les factures d'abonnement sont des enregistrements internes de suivi, pas des factures fiscales.
- Les paiements manuels disponibles sont les espèces et les virements bancaires.
- Le paiement en ligne et le renouvellement automatique ne sont pas disponibles.
- L'installation PWA de la carte n'est pas Apple Wallet ni Google Wallet.
- Les quotas numériques doivent être considérés comme non disponibles tant que leur contrôle serveur n'est pas livré et testé.
- La structure de données des réseaux collectifs existe, mais les parcours métier complets restent à développer.

## Qualité et sécurité

La présence d'une fonctionnalité dans le dépôt ne signifie pas qu'elle a été testée en production. Avant déploiement, exécuter build, lint, tests fonctionnels, tests d'isolation RLS et essais sur appareils réels. Vérifier séparément l'état des migrations Supabase.
