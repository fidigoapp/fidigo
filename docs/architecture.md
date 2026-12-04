# Fidigo — architecture fonctionnelle

## Principes

Fidigo utilise une architecture **Feature-First** : chaque domaine métier possède ses pages, composants, schémas de validation, actions serveur et tests. Les composants transverses restent dans `components/ui`, les clients techniques dans `lib`.

## Structure cible

```text
app/
  [locale]/
    layout.tsx
    page.tsx
    (auth)/
      login/
    (merchant)/
      dashboard/
      customers/
      loyalty-program/
      rewards/
      scanner/
      transactions/
    (customer)/
      card/[token]/
      rewards/
      history/
features/
  auth/
  merchant/
  dashboard/
  customers/
  loyalty-program/
  cards/
  scanner/
  rewards/
  transactions/
components/
  ui/
  layout/
lib/
  i18n/
  supabase/
  security/
  validations/
```

## Langues et sens d’écriture

- Français : `fr`, direction `ltr`.
- Arabe tunisien : `ar-TN`, direction `rtl`.
- La langue est portée par le segment URL : `/fr/...` et `/ar-TN/...`.
- Les libellés sont centralisés dans `lib/i18n/dictionaries.ts`.
- Les styles doivent utiliser les propriétés CSS logiques Tailwind : `ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `border-s`, `start-*` plutôt que left/right.
- Les numéros de téléphone, codes OTP, QR tokens et montants doivent rester en affichage LTR même dans une page RTL (utiliser `dir="ltr"` sur ces éléments).

## Domaines métier MVP

1. Authentification téléphone + OTP.
2. Gestion du commerce et de ses membres.
3. Tableau de bord.
4. Programme de fidélité : points OU tampons.
5. Clients et cartes digitales.
6. Scanner QR.
7. Récompenses et utilisations.
8. Historique des transactions.

## Sécurité multi-commerce

- Supabase Auth identifie l'utilisateur.
- L'appartenance au commerce est vérifiée côté serveur.
- RLS isole les données de chaque commerce.
- Le navigateur ne choisit jamais librement le tenant_id d'une opération sensible.
- Les soldes sont modifiés uniquement par des opérations serveur atomiques.
- Les QR codes contiennent un jeton aléatoire, jamais des données personnelles.

## Règles d'implémentation

- Pas de logique métier dans les pages App Router.
- Une feature expose une API publique via son fichier `index.ts`.
- Les composants partagés ne contiennent pas de logique métier spécifique à un domaine.
- Ne pas introduire de microservices pour le MVP.
