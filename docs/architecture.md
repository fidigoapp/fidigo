# Fidigo — architecture Feature-First, FR / ar-TN

## 1. Principes d'architecture

Fidigo utilise une architecture **Feature-First** (organisée par domaine métier), avec Next.js App Router et Supabase.

- Une feature possède ses pages, composants métier, schémas de validation, actions serveur, accès aux données, types et tests.
- Les composants génériques et visuels sont partagés dans `components/ui`.
- Les fonctions transversales (i18n, Supabase, sécurité, formatage) sont dans `lib`.
- Les pages App Router restent fines : elles valident les paramètres de route et délèguent l'affichage à une feature.
- Pas de microservices pour le MVP.

## 2. Structure cible

```text
app/
  layout.tsx
  page.tsx                         # redirection vers /fr
  [locale]/
    layout.tsx                     # valide la locale et pose lang + dir
    page.tsx                       # entrée de l'espace commerçant
    (auth)/
      login/page.tsx
      verify-otp/page.tsx
    (merchant)/
      layout.tsx
      dashboard/page.tsx
      customers/page.tsx
      loyalty-program/page.tsx
      scanner/page.tsx
      rewards/page.tsx
      transactions/page.tsx
      settings/page.tsx
    (customer)/
      card/[token]/page.tsx
      rewards/page.tsx
      history/page.tsx

features/
  auth/
    components/
    actions/
    schemas/
    index.ts
  merchants/
    components/
    actions/
    schemas/
    index.ts
  dashboard/
    components/
    pages/
    hooks/
    index.ts
  customers/
    components/
    actions/
    schemas/
    index.ts
  loyalty-programs/
    components/
    actions/
    schemas/
    index.ts
  loyalty-cards/
    components/
    actions/
    schemas/
    index.ts
  scanner/
    components/
    actions/
    index.ts
  rewards/
    components/
    actions/
    schemas/
    index.ts
  transactions/
    components/
    actions/
    index.ts

components/
  ui/                              # Button, Card, Input, Table...
  layout/                          # éléments de structure réutilisables
  shared/                          # éléments communs sans logique métier

lib/
  i18n/
    config.ts
    dictionaries.ts
  supabase/
    client.ts
    server.ts
  security/
  validations/
  utils.ts

docs/
  architecture.md
```

## 3. Langues et RTL

Locales supportées :

| Locale | Langue | Direction |
|---|---|---|
| `fr` | Français | `ltr` |
| `ar-TN` | Arabe tunisien | `rtl` |

- La langue est portée par l'URL : `/fr` et `/ar-TN`.
- La racine `/` redirige vers la langue par défaut, actuellement `/fr`.
- `lib/i18n/config.ts` centralise les locales et la direction.
- `lib/i18n/dictionaries.ts` centralise les textes français et arabe tunisien.
- `components/language-switcher.tsx` change de langue en conservant le chemin courant.
- Le layout de locale définit `lang` et `dir` pour tout le contenu de la page.
- Une police arabe dédiée est chargée pour `ar-TN`.

### Règles RTL obligatoires

Utiliser les propriétés CSS logiques Tailwind :

- `ms-*`, `me-*` au lieu de `ml-*`, `mr-*`.
- `ps-*`, `pe-*` au lieu de `pl-*`, `pr-*`.
- `text-start`, `text-end` au lieu de `text-left`, `text-right`.
- `border-s`, `border-e` au lieu de `border-l`, `border-r`.
- `start-*`, `end-*` au lieu de `left-*`, `right-*`.

Les données techniques qui doivent rester lisibles de gauche à droite gardent `dir="ltr"` : numéros de téléphone, codes OTP, identifiants, QR tokens, adresses e-mail, montants et références de transaction.

Ne pas inverser manuellement les icônes ou les logos. Les icônes directionnelles peuvent être inversées uniquement si leur sens visuel l'exige.

### Sélecteurs natifs (select)

Les champs `select` natifs partagent leur apparence dans `app/globals.css` : flèche SVG intégrée au fond du champ, centrée verticalement et positionnée avec les propriétés logiques pour le français (LTR) et l'arabe tunisien (RTL). Ne pas ajouter une deuxième icône `ChevronDown` positionnée en absolu à côté d'un `select`, car son alignement dépendrait de la hauteur et des marges du conteneur. Les composants peuvent conserver leurs classes de hauteur, bordure, couleur et focus ; le style global gère uniquement la flèche et l'espace qui lui est réservé.

## 4. Convention d'une feature

Exemple pour `features/customers` :

- `components/` : composants propres aux clients.
- `actions/` : Server Actions et opérations serveur autorisées.
- `schemas/` : validations Zod des entrées.
- `hooks/` : hooks React spécifiques à cette feature, si nécessaire.
- `types/` : types métier propres au domaine, si nécessaire.
- `index.ts` : API publique de la feature.

Une feature ne doit pas importer les fichiers internes d'une autre feature. Elle utilise son API publique `index.ts` ou un service partagé dans `lib`.

## 5. Domaines métier présents dans le dépôt

1. Authentification commerçant et espace multi-commerce.
2. Administration Fidigo : commerces, statuts et espace de support temporaire.
3. Catalogue des offres et contrôle des droits fonctionnels.
4. Factures internes et paiements manuels.
5. Tableau de bord commerçant.
6. Programme de fidélité : points ou tampons.
7. Gestion des clients, inscription publique et cartes digitales.
8. Scanner QR, récompenses et historique.
9. Personnalisation de la marque, de la carte et de l'inscription.
10. Carte client web et expérience PWA.
11. Centre d’aide commerçant et CMS éditorial Super Admin.

Les limites et fonctions non disponibles sont détaillées dans [la documentation fonctionnelle](product-functional-spec.md).

## 6. Sécurité multi-commerce

- Supabase Auth identifie l'utilisateur.
- L'appartenance au commerce est vérifiée côté serveur.
- RLS isole les données de chaque commerce.
- Le navigateur ne choisit jamais librement le `tenant_id` d'une opération sensible.
- Les soldes sont modifiés uniquement par des opérations serveur atomiques.
- Les QR codes contiennent un jeton aléatoire, jamais des données personnelles.
- Toute mutation de points, tampons ou récompenses écrit une transaction d'historique dans la même opération atomique.

## Centre d’aide et gestion éditoriale

Le domaine `features/help-center` contient les types, les composants de consultation commerçant et l’éditeur Super Admin. Les routes `/[locale]/help` et `/[locale]/help/[slug]` sont placées dans le groupe protégé `(merchant)`. La route `/[locale]/super-admin/help-center` vérifie `isPlatformAdmin()`.

Les tables `help_categories` et `help_articles` stockent les contenus FR et ar-TN, les catégories, les mots-clés, l’ordre et le statut brouillon/publié. RLS autorise la lecture des articles publiés aux membres commerçants authentifiés et réserve les mutations aux administrateurs actifs de `platform_admins`. La recherche du Centre d’aide est effectuée côté interface sur le corpus publié chargé pour le commerçant. Les champs arabes d’article peuvent être complétés depuis l’éditeur ; à défaut, le français est affiché.

## 7. État de la fondation

Le dépôt contient les routes localisées, les espaces commerçant et Super Admin, les domaines de fidélité, le portail client, les offres et le suivi manuel des paiements. Les migrations SQL correspondantes sont versionnées dans `supabase/migrations/`.

La présence du code ne prouve pas qu'une migration a été appliquée sur le projet Supabase ni que le parcours a été testé en production. Les statuts détaillés sont tenus dans [la documentation fonctionnelle](product-functional-spec.md) et [le guide des migrations](database-migrations.md).


## Quotas d'utilisation des offres

Les offres stockent `max_programs` et `max_customers` (entier positif ou `NULL` pour illimité). L'affectation copie ces valeurs dans `tenant_subscriptions.contract_max_programs` et `contract_max_customers`. Deux triggers PostgreSQL appliquent les plafonds à l'insertion dans `loyalty_programs` et `customers`. Les clients sont comptés une seule fois par commerce, indépendamment du nombre de programmes auxquels ils adhèrent. Les programmes désactivés restent comptabilisés. Les contrôles prennent un verrou transactionnel consultatif par commerce pour éviter les dépassements en cas de requêtes simultanées.


## Création commerciale et configuration initiale du programme

Le formulaire Super Admin transmet l'offre, la périodicité et la date de début. L'action serveur crée d'abord l'identité Auth et le commerce, puis affecte l'offre standard ou crée/affecte une offre personnalisée via les RPC administratives. L'affectation utilise le mécanisme de facturation existant pour générer la première facture. En cas d'échec, l'action tente de supprimer le commerce et l'utilisateur Auth. Le programme initial est configuré ensuite par le commerçant via une RPC qui résout son commerce à partir de son adhésion active et protège le type du programme après émission de cartes.


Le tableau de bord commerçant ne lit pas directement `tenant_subscriptions` : la fonction `merchant_get_usage_limits()` renvoie uniquement les deux quotas du commerce résolu depuis l'adhésion active de l'utilisateur. La table d'abonnement reste réservée au Super Admin.


## Gestion multi-programmes côté commerçant

La feature `loyalty-programs` expose désormais une page catalogue des programmes du commerce, avec consultation du détail, création, modification dans une modale et activation/désactivation. La lecture de la liste reste tenant-scoped via RLS. Les mutations passent par les RPC `merchant_create_loyalty_program`, `merchant_update_loyalty_program` et `merchant_set_loyalty_program_status`, qui résolvent le commerce depuis l'adhésion active du propriétaire/gestionnaire et vérifient les droits de l'offre. La limite contractuelle est appliquée par le trigger de quota PostgreSQL déjà en place. Le tableau de bord charge les paramètres de chaque programme et le nombre de récompenses associées.

La migration 27 ajoute l'identité QR et le lien privé au profil client, avec une carte indépendante par programme/version. Les RPC de création publique et manuelle acceptent une liste de programmes actifs. Le scanner retrouve le profil partagé puis expose les cartes pour choisir celle à créditer.


## Cycle de vie des programmes — modèle cible

Le modèle cible sépare une famille de programme de ses versions de règles. Les cartes sont immuablement rattachées à une version ; les changements de règles créent une nouvelle version et ne déplacent ni soldes ni clients. L'ancienne version passe en transition (30 jours par défaut, 1 à 90 jours configurables), cesse d'accepter de nouvelles adhésions et continue d'accepter les opérations des cartes existantes jusqu'à l'échéance. Après échéance, les opérations sont refusées côté RPC même si la tâche de clôture planifiée est en retard ; la version est conservée en lecture seule. Le quota max_programs doit compter les familles, pas les versions. Les exigences détaillées, les états, l'audit et les critères d'acceptation sont dans [loyalty-program-lifecycle.md](loyalty-program-lifecycle.md).

Les migrations 25 et 26 introduisent le modèle famille/version, les transitions, la clôture planifiée et la sélection de la version courante dans les flux d'inscription publique et d'ajout manuel. Les opérations historiques continuent à cibler la version portée par la carte. La migration 27 étend le modèle aux adhésions multiples, au QR unique par client et au sélecteur de programme du scanner. La page publique du client affiche toutes ses cartes indépendantes. Les migrations doivent être appliquées et les parcours testés avant activation en production.


## Identité client et adhésions multiples

`customers` reste le profil unique du client dans un commerce. Les lignes `loyalty_cards` représentent les adhésions : une ligne par couple client/programme-version, avec un solde indépendant. Les jetons `customers.qr_token` et `customers.public_token` portent l'identité partagée. Les anciens jetons `loyalty_cards.qr_token/public_token` sont conservés pour compatibilité historique.

Les RPC publiques ne reçoivent jamais un tenant_id. Elles résolvent le commerce depuis le slug, vérifient que chaque programme sélectionné est actif et accepte les nouveaux membres, puis créent le profil et toutes les cartes dans une seule transaction. Les RPC commerçant résolvent le tenant depuis l'appartenance authentifiée et appliquent les mêmes règles. Le scanner retourne les cartes rattachées au profil et l'opération de fidélité continue à cibler l'identifiant de carte sélectionné.


## Espace de facturation Super Admin

La route /[locale]/super-admin/subscriptions charge les commerces, abonnements, factures, paiements, événements du journal commercial et exécutions de génération. Le composant BillingWorkspace orchestre les deux vues par onglets et le bandeau compact de surveillance. La vue « Commerces & factures » est affichée par défaut ; SubscriptionBillingManagement présente la recherche, les filtres, le tableau et les détails de règlement. CommercialOperationLog est un composant client avec filtres Tout/KO/OK et tableau dense à cinq colonnes. Le compteur KO agrège les résultats ko et system_error parmi les 100 événements récupérés.

Cette réorganisation est purement interface : elle ne modifie ni les politiques RLS, ni les RPC de facturation, ni les règles de création des factures. Le compteur du journal représente les incidents présents dans la fenêtre chargée, pas un total historique exhaustif.
