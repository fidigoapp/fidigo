# Connexion commerçant par SMS OTP

Fidigo utilise Supabase Auth Phone OTP : le commerçant saisit son numéro tunisien, reçoit un code à 6 chiffres par SMS, puis valide ce code pour ouvrir sa session.

## Configuration Supabase requise

Le code applicatif est prêt, mais l'envoi réel des SMS dépend de la configuration du projet Supabase :

1. Ouvrir **Authentication → Sign In / Providers → Phone** et activer l'authentification par téléphone.
2. Configurer un fournisseur SMS pris en charge par Supabase et renseigner ses identifiants dans le tableau de bord Supabase. Vérifier explicitement que le fournisseur peut livrer des SMS vers les numéros tunisiens (+216), ainsi que les coûts et règles applicables.
3. Configurer le modèle SMS pour inclure le code OTP Supabase, par exemple `{{ .Code }}`.
4. Régler la durée de validité et les limites d'envoi/validation adaptées au lancement.
5. Activer une protection CAPTCHA et limiter les tentatives avant toute ouverture publique afin d'éviter l'abus et les coûts SMS inattendus.
6. Ajouter les URL de production et de prévisualisation autorisées dans les paramètres d'URL du projet Supabase si nécessaire.

## Parcours implémenté

- `/[locale]/login` : page de connexion en français et arabe tunisien.
- Le numéro saisi peut être composé des 8 chiffres tunisiens ou être saisi au format international `+216XXXXXXXX`.
- `signInWithOtp({ phone, options: { shouldCreateUser: true } })` envoie le code et autorise la création du compte Auth lors de la première connexion.
- `verifyOtp({ phone, token, type: "sms" })` valide le code et établit la session.
- Le tableau de bord vérifie les claims côté serveur et redirige les visiteurs non connectés vers la page de connexion.
- `proxy.ts` renouvelle la session Supabase pour Next.js 16.
- Le bouton de déconnexion ferme la session Supabase.

## Variables d'environnement

Dans `.env.local` :

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Utiliser la clé publique/anon (ou publishable) uniquement. Ne jamais exposer une clé `service_role` ou une clé secrète dans une variable `NEXT_PUBLIC_*`.

## Limite avant production

La configuration du fournisseur SMS, sa couverture réelle en Tunisie, la facturation, les limites, le CAPTCHA et les tests de bout en bout doivent être validés dans le projet Supabase. Le code seul ne garantit pas la livraison d'un SMS.
