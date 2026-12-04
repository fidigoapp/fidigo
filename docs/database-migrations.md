# Fidigo — migrations Supabase

Les migrations SQL du projet sont conservées dans `supabase/migrations/` et doivent être appliquées dans l'ordre chronologique de leur nom.

## Première installation

Dans Supabase Dashboard > SQL Editor :

1. Ouvrir `supabase/migrations/20261204160000_platform_admins.sql` et exécuter le script.
2. Ouvrir `supabase/migrations/20261204170000_fidigo_tenant_core.sql` et exécuter le script sur le projet Supabase de développement.
3. Ouvrir `supabase/migrations/20261204180000_collective_loyalty_networks.sql` et exécuter le script en dernier.
4. Vérifier la présence des tables individuelles, des tables Super Admin et des tables collectives décrites dans `supabase/README.md`.
5. Vérifier que RLS est activé sur chacune de ces tables.
6. Tester avec deux comptes commerçants distincts : aucun ne doit pouvoir lire les données de l'autre commerce. Vérifier également qu'un commerce non partenaire ne peut pas consulter le catalogue d'un réseau auquel il n'appartient pas.

La branche Super Admin contient les trois migrations. Elles doivent être appliquées dans l'ordre indiqué ci-dessus sur le même projet Supabase.

## Ce que fournit la migration tenant core

- Un profil lié à chaque utilisateur Supabase Auth via trigger.
- Les commerces et leurs membres avec rôles `owner`, `manager`, `staff`.
- Un programme de fidélité par commerce (points ou tampons).
- Les clients, cartes QR, récompenses et transactions.
- Une fonction `create_merchant_tenant` qui rattache le commerce au compte actuellement authentifié. Le navigateur ne choisit pas le propriétaire.
- RLS pour isoler les lectures par commerce.
- Aucun droit direct d'écriture sur les tables métier depuis le navigateur : les mutations doivent passer par des opérations serveur validées et atomiques.

## Ce que fournit la migration collective

- Autorise plusieurs programmes individuels par commerce, sans supprimer les cartes existantes.
- Ajoute les réseaux collectifs administrés par Fidigo et leurs commerces partenaires.
- Ajoute les adhérents collectifs, les liens facultatifs vers les fiches client locales, les portefeuilles, les récompenses et le journal des opérations.
- Prépare des clés d'idempotence pour empêcher qu'une même opération collective soit enregistrée deux fois.
- N'expose pas les soldes, les adhérents et les historiques collectifs aux autres commerçants via une lecture directe.
- Ne donne pas aux commerçants le droit de créer eux-mêmes un réseau.

## Important : pas encore prêt pour les données réelles

Cette migration est une fondation de schéma et de lecture isolée. Les opérations sécurisées d'ajout de points/tampons individuels, de création de clients, de création/utilisation de récompenses, d'inscription à un réseau, d'association d'un client local à un membre collectif, de crédit/débit du portefeuille collectif et d'échange de récompenses doivent encore être développées sous forme de fonctions/RPC ou Server Actions contrôlées, puis testées.

Le commit dans GitHub ne lance pas la migration. Il faut l'exécuter explicitement dans le projet Supabase voulu. Ne jamais coller une clé `service_role` dans le navigateur ou dans une variable `NEXT_PUBLIC_*`.
