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

## 4. Convention d'une feature

Exemple pour `features/customers` :

- `components/` : composants propres aux clients.
- `actions/` : Server Actions et opérations serveur autorisées.
- `schemas/` : validations Zod des entrées.
- `hooks/` : hooks React spécifiques à cette feature, si nécessaire.
- `types/` : types métier propres au domaine, si nécessaire.
- `index.ts` : API publique de la feature.

Une feature ne doit pas importer les fichiers internes d'une autre feature. Elle utilise son API publique `index.ts` ou un service partagé dans `lib`.

## 5. Domaines métier MVP

1. Authentification commerçant par téléphone et OTP.
2. Création et gestion du commerce et de ses membres.
3. Tableau de bord.
4. Programme de fidélité : points OU tampons.
5. Gestion des clients et inscription autonome.
6. Cartes digitales et QR codes.
7. Scanner QR.
8. Récompenses et utilisations.
9. Historique des transactions.
10. Interface client : carte, récompenses et historique.

## 6. Sécurité multi-commerce

- Supabase Auth identifie l'utilisateur.
- L'appartenance au commerce est vérifiée côté serveur.
- RLS isole les données de chaque commerce.
- Le navigateur ne choisit jamais librement le `tenant_id` d'une opération sensible.
- Les soldes sont modifiés uniquement par des opérations serveur atomiques.
- Les QR codes contiennent un jeton aléatoire, jamais des données personnelles.
- Toute mutation de points, tampons ou récompenses écrit une transaction d'historique dans la même opération atomique.

## 7. État de cette fondation

Déjà préparé dans le dépôt :

- Routes localisées `/[locale]`.
- Redirection de `/` vers `/fr`.
- Configuration des locales `fr` et `ar-TN`.
- Dictionnaires bilingues de base.
- Sélecteur de langue qui conserve la route.
- Layout de locale avec `lang` et `dir`.
- Police arabe et règles CSS RTL.
- Premier dashboard Feature-First localisé.

À construire ensuite : les features métier listées ci-dessus, leurs routes dédiées, les opérations Supabase, les validations, les tests RTL/LTR et les tests de sécurité RLS. Le dashboard actuel contient encore des données de démonstration ; il ne représente pas des données réelles de Supabase.
