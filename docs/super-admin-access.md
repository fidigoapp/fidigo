# Fidigo — accès Super Admin

## Architecture

- Connexion dédiée : `/[locale]/super-admin/login`.
- Tableau de bord protégé : `/[locale]/super-admin`.
- Authentification par adresse e-mail et mot de passe avec Supabase Auth.
- Aucun OTP, aucun code SMS, aucun lien de confirmation e-mail et aucune inscription publique depuis l'application.
- L'autorisation est déterminée exclusivement par la table `public.platform_admins`.
- Un compte commerçant ou un utilisateur ordinaire ne devient jamais Super Admin en envoyant un rôle depuis le navigateur.
- La table d'autorisation n'accorde à un utilisateur authentifié que la lecture de sa propre ligne active. Aucun droit client d'insertion, de modification ou de suppression n'est accordé.

## Préparer Supabase

1. Dans Supabase Dashboard > Authentication > Users, créer manuellement un utilisateur avec son adresse e-mail et un mot de passe temporaire fort.
2. Lors de la création, marquer l'adresse e-mail comme confirmée (ou utiliser l'option équivalente « Auto Confirm User »). Aucun e-mail de confirmation ne sera alors nécessaire.
3. Ne pas activer d'inscription publique dans Fidigo. La page Super Admin utilise uniquement `signInWithPassword`, jamais `signUp`.
4. Copier l'UUID du nouvel utilisateur.
5. Dans Supabase SQL Editor, exécuter :

```sql
insert into public.platform_admins (user_id, display_name)
values ('UUID_AUTH_USER', 'Nom de l’administrateur');
```

Répéter la procédure pour chaque Super Admin de confiance. Le compte doit exister dans Supabase Auth et son UUID doit être présent dans `platform_admins` avec `is_active = true`.

## Migration

Appliquer `supabase/migrations/20261204160000_platform_admins.sql` dans Supabase SQL Editor avant d'utiliser la liste d'autorisation.

Pour désactiver immédiatement un administrateur :

```sql
update public.platform_admins
set is_active = false
where user_id = 'UUID_AUTH_USER';
```

Pour réactiver un compte de confiance :

```sql
update public.platform_admins
set is_active = true
where user_id = 'UUID_AUTH_USER';
```

## Accès temporaire à un espace commerçant

Le Super Admin peut ouvrir le backoffice d’un commerce actif depuis sa fiche dans l’administration. La migration `20261205170000_super_admin_merchant_workspace.sql` ajoute ce mode d’accès :

- Le Super Admin reste connecté avec son propre compte ; aucun mot de passe commerçant n’est utilisé.
- Une session de support limitée à un seul commerce est créée en base et expire après deux heures.
- L’interface affiche un bandeau « Mode Super Admin actif », un sélecteur pour changer de commerce et un bouton « Retour à l’administration ».
- L’appartenance technique temporaire est explicitement marquée `is_platform_admin_access`. Si une appartenance existait déjà, ses valeurs d’origine sont restaurées à la sortie ; sinon, l’appartenance temporaire est supprimée.
- Les ouvertures et fermetures sont consignées dans `platform_admin_audit_logs`. Les opérations de fidélité restent effectuées avec l’identité Auth du Super Admin.
- Seuls les commerces actifs peuvent être ouverts. Les fonctionnalités restent limitées par l’offre active du commerce.

Appliquer la migration 14 après `20261205160000_subscription_offers_admin.sql` avant d’utiliser cette fonctionnalité.

## Vérifications avant production

- Tester avec un e-mail/mot de passe incorrect : la connexion doit échouer.
- Tester avec un utilisateur Auth ordinaire absent de `platform_admins` : il ne doit pas accéder au tableau de bord Super Admin.
- Tester avec un administrateur actif : accès autorisé.
- Désactiver cet administrateur dans `platform_admins` : l'accès doit être refusé côté serveur.
- Ne jamais exposer `SUPABASE_SERVICE_ROLE_KEY` dans une variable `NEXT_PUBLIC_*` ou dans un composant client.
- Toute future route API, Server Action ou requête d'administration doit appeler le contrôle d'accès côté serveur. Masquer un lien dans l'interface n'est pas une protection.

## Limites actuelles

Le tableau de bord est un socle sécurisé et les rubriques d'administration sont des emplacements de développement. La gestion graphique des administrateurs, des commerces, des abonnements et des paiements n'est pas encore implémentée. La table `platform_admin_audit_logs` est préparée mais aucun événement métier n'y est encore écrit.
