# Fidigo — accès Super Admin

## Architecture

- Connexion dédiée : `/[locale]/super-admin/login`.
- Tableau de bord protégé : `/[locale]/super-admin`.
- Authentification par SMS OTP Supabase, sans création automatique de compte.
- L'autorisation est déterminée exclusivement par la table `public.platform_admins`.
- Un compte commerçant ou un utilisateur ordinaire ne devient jamais Super Admin en envoyant un rôle depuis le navigateur.
- La table d'autorisation n'accorde à un utilisateur authentifié que la lecture de sa propre ligne active. Aucun droit client d'insertion, de modification ou de suppression n'est accordé.

## Migration

Appliquer `supabase/migrations/20261204160000_platform_admins.sql` dans Supabase SQL Editor.

## Ajouter le premier Super Admin ou un autre administrateur de confiance

1. Dans Supabase Dashboard > Authentication > Users, créer/inviter le compte avec le numéro de téléphone de l'administrateur. Le compte doit exister avant la première connexion : la page Super Admin n'autorise pas la création de compte par OTP.
2. Copier l'UUID de cet utilisateur.
3. Dans Supabase SQL Editor, exécuter une commande comme :

```sql
insert into public.platform_admins (user_id, display_name)
values ('UUID_AUTH_USER', 'Nom de l’administrateur');
```

Pour un administrateur supplémentaire, répéter la procédure avec son propre utilisateur Auth et son propre UUID. Ne jamais donner l'accès SQL à un commerçant.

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

## Vérifications avant production

- Tester avec un numéro qui n'existe pas dans Auth : aucun compte ne doit être créé par la page Super Admin.
- Tester avec un compte Auth ordinaire : le code OTP ne doit pas ouvrir le tableau de bord Super Admin.
- Tester avec un administrateur actif : accès autorisé.
- Désactiver cet administrateur dans `platform_admins` : accès refusé après renouvellement de session / nouvelle requête.
- Ne jamais exposer `SUPABASE_SERVICE_ROLE_KEY` dans une variable `NEXT_PUBLIC_*` ou dans un composant client.
- Toute future route API, Server Action ou requête d'administration doit appeler le contrôle d'accès côté serveur. Masquer un lien dans l'interface n'est pas une protection.

## Limites actuelles

Le tableau de bord est un socle sécurisé et les rubriques d'administration sont des emplacements de développement. La gestion graphique des administrateurs, des commerces, des abonnements et des paiements n'est pas encore implémentée. La table `platform_admin_audit_logs` est préparée mais aucun événement métier n'y est encore écrit.
