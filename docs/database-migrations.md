# Fidigo — migrations Supabase

Les migrations SQL du projet sont conservées dans `supabase/migrations/` et doivent être appliquées dans l'ordre chronologique de leur nom.

## Première installation

Dans Supabase Dashboard > SQL Editor :

1. Ouvrir `supabase/migrations/20261204160000_platform_admins.sql` et exécuter le script.
2. Ouvrir `supabase/migrations/20261204170000_fidigo_tenant_core.sql` et exécuter le script sur le projet Supabase de développement.
3. Vérifier la présence des tables `profiles`, `tenants`, `tenant_members`, `loyalty_programs`, `customers`, `loyalty_cards`, `rewards` et `loyalty_transactions`.
4. Vérifier que RLS est activé sur chacune de ces tables.
5. Tester avec deux comptes commerçants distincts : aucun ne doit pouvoir lire les données de l'autre commerce.

La branche Super Admin contient les deux migrations. Elles doivent être appliquées dans l'ordre indiqué ci-dessus sur le même projet Supabase.

## Ce que fournit la migration tenant core

- Un profil lié à chaque utilisateur Supabase Auth via trigger.
- Les commerces et leurs membres avec rôles `owner`, `manager`, `staff`.
- Un programme de fidélité par commerce (points ou tampons).
- Les clients, cartes QR, récompenses et transactions.
- Une fonction `create_merchant_tenant` qui rattache le commerce au compte actuellement authentifié. Le navigateur ne choisit pas le propriétaire.
- RLS pour isoler les lectures par commerce.
- Aucun droit direct d'écriture sur les tables métier depuis le navigateur : les mutations doivent passer par des opérations serveur validées et atomiques.

## Important : pas encore prêt pour les données réelles

Cette migration est une fondation de schéma et de lecture isolée. Les opérations sécurisées d'ajout de points/tampons, de création de clients, de création/utilisation de récompenses et d'inscription client par QR doivent encore être développées sous forme de fonctions/RPC ou Server Actions contrôlées, puis testées.

Le commit dans GitHub ne lance pas la migration. Il faut l'exécuter explicitement dans le projet Supabase voulu. Ne jamais coller une clé `service_role` dans le navigateur ou dans une variable `NEXT_PUBLIC_*`.
