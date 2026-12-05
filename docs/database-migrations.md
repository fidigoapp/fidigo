# Fidigo — migrations Supabase

Les migrations SQL du projet sont conservées dans `supabase/migrations/` et doivent être appliquées dans l'ordre chronologique de leur nom.

## Première installation

Dans Supabase Dashboard > SQL Editor, sur un projet de développement :

1. Exécuter `supabase/migrations/20261204160000_platform_admins.sql`.
2. Exécuter `supabase/migrations/20261204170000_fidigo_tenant_core.sql`.
3. Exécuter `supabase/migrations/20261204180000_collective_loyalty_networks.sql`.
4. Exécuter `supabase/migrations/20261204220000_platform_admin_merchant_management.sql`.
5. Exécuter `supabase/migrations/20261204230000_platform_admin_merchant_status.sql`.
6. Exécuter `supabase/migrations/20261205090000_secure_loyalty_operations.sql`.
7. Exécuter `supabase/migrations/20261205100000_customer_birthdate_email.sql`.
8. Exécuter `supabase/migrations/20261205110000_customer_card_status.sql`.
9. Exécuter `supabase/migrations/20261205120000_reward_management.sql`.
10. Exécuter `supabase/migrations/20261205130000_merchant_qr_card_lookup.sql`.
11. Vérifier la présence des tables individuelles, des tables Super Admin et des tables collectives décrites dans `supabase/README.md`.
12. Vérifier que RLS est activé sur chacune de ces tables.
13. Tester avec deux comptes commerçants distincts : aucun ne doit pouvoir lire les données de l'autre commerce. Vérifier également qu'un commerce non partenaire ne peut pas consulter le catalogue d'un réseau auquel il n'appartient pas.

Les dix migrations doivent être appliquées dans l'ordre indiqué ci-dessus sur le même projet Supabase. La migration tenant core constitue la base multi-commerce ; les migrations Super Admin, réseau collectif et gestion des commerçants s'appuient sur cette architecture.

## Ce que fournit la migration tenant core

- Un profil lié à chaque utilisateur Supabase Auth via trigger.
- Les commerces et leurs membres avec rôles `owner`, `manager`, `staff`.
- Un programme de fidélité initial par commerce (points ou tampons).
- Les clients, cartes QR, récompenses et transactions.
- Une fonction `create_merchant_tenant` qui rattache le commerce au compte actuellement authentifié. Le navigateur ne choisit pas le propriétaire.
- RLS pour isoler les lectures par commerce.
- Aucun droit direct d'écriture sur les tables métier depuis le navigateur : les mutations doivent passer par des opérations serveur validées et atomiques.

## Ce que fournit la migration Super Admin

- Une liste d'autorisation `platform_admins` pour les administrateurs de la plateforme.
- Une fonction de vérification côté base, avec des droits RLS dédiés.
- Une table d'audit destinée aux événements d'administration.

La connexion Super Admin utilise un compte Supabase Auth provisionné manuellement ; aucune inscription publique n'est prévue.

## Ce que fournit la migration collective

- Autorise plusieurs programmes individuels par commerce, sans supprimer les cartes existantes.
- Ajoute les réseaux collectifs administrés par Fidigo et leurs commerces partenaires.
- Ajoute les adhérents collectifs, les liens facultatifs vers les fiches client locales, les portefeuilles, les récompenses et le journal des opérations.
- Prépare des clés d'idempotence pour empêcher qu'une même opération collective soit enregistrée deux fois.
- N'expose pas les soldes, les adhérents et les historiques collectifs aux autres commerçants via une lecture directe.
- Ne donne pas aux commerçants le droit de créer eux-mêmes un réseau.

## Ce que fournit la migration de gestion des commerçants

- Autorise les Super Admins à lire, via RLS, les commerces et les données associées nécessaires à leur inspection (gérants, programmes, clients, cartes, récompenses et transactions).
- Ajoute la fonction sécurisée `admin_create_merchant`, qui crée atomiquement le commerce, son propriétaire, son programme de fidélité et une entrée d'audit.
- La fonction exige un utilisateur propriétaire déjà créé dans Supabase Auth. La création du compte Auth doit être effectuée par une action serveur de confiance ; cette migration ne crée pas de compte Auth et n'ajoute aucun champ téléphone, adresse ou abonnement.
- Les nouveaux commerces sont créés avec le statut `pending`. L'appel RPC est réservé aux utilisateurs présents et actifs dans `platform_admins`.

## Ce que fournit la migration de statut des commerçants

- Permet aux Super Admins d'activer ou de suspendre un commerce via la fonction contrôlée `admin_set_merchant_status`.
- Chaque changement de statut est ajouté au journal `platform_admin_audit_logs`.
- Renforce `is_active_tenant_member` : un membre ne peut accéder aux données de son commerce que si le commerce est lui-même actif. La suspension bloque ainsi l'accès aux données tenant-scoped sans supprimer les clients, cartes ou historiques.

## Ce que fournit la migration des opérations de fidélité

- Lie les récompenses au programme de fidélité concerné, en conservant les anciennes récompenses dont le programme ne peut pas être déterminé automatiquement.
- Ajoute les RPC réservées aux utilisateurs authentifiés pour créer un client et sa carte, créer une récompense, créditer des points, ajouter un tampon et échanger une récompense.
- Chaque opération retrouve le commerce à partir de la carte et de l'utilisateur connecté ; aucun identifiant de commerce fourni par le navigateur n'est considéré comme une autorisation.
- Vérifie que le commerce est actif, que le membre est actif, que la carte et le programme sont actifs et que la récompense appartient au même commerce et au même programme.
- Verrouille la carte pendant l'opération pour éviter les courses concurrentes ; le solde et le journal des transactions sont modifiés dans la même transaction SQL.
- Refuse les montants invalides et les échanges lorsque le solde est insuffisant. Les soldes ne sont jamais modifiables directement par le navigateur.

Les Server Actions `createCustomerAction`, `createRewardAction`, `addPointsAction`, `addStampAction` et `redeemRewardAction` appellent ces RPC avec la session Supabase de l'utilisateur. L'interface commerçant permet d'ajouter un client, de créer une récompense et de gérer les soldes de ses cartes. Ne jamais utiliser la clé `service_role` pour ces opérations.

## Ce que fournit la migration des informations et du statut des cartes client

- Ajoute les colonnes facultatives `birth_date` et `email` aux clients.
- Ajoute la RPC sécurisée `merchant_set_loyalty_card_status` pour bloquer ou débloquer une carte depuis le contexte du commerçant authentifié.
- Un blocage conserve le client, le solde de points/tampons et l'historique. Les RPC d'ajout de points, de tampons et d'échange de récompense refusent déjà les cartes dont le statut n'est pas `active`.
- L'interface Clients affiche le statut et permet de bloquer ou débloquer une carte avec confirmation. Ne jamais modifier le statut directement depuis le navigateur.

## Ce que fournit la migration de gestion des récompenses

- Permet au commerçant authentifié de modifier le nom, la description et le coût d'une récompense.
- Permet d'activer ou de désactiver une récompense sans perdre son historique.
- Autorise la suppression uniquement si aucune transaction ne référence la récompense.
- Si une récompense a déjà été utilisée, sa suppression est refusée : il faut la désactiver afin de conserver l'historique.
- Les RPC déterminent le commerce depuis l'utilisateur connecté et vérifient l'appartenance de la récompense au commerce ; aucun identifiant de commerce fourni par le navigateur n'est utilisé.
- Les modifications passent par des fonctions SQL sécurisées et des Server Actions authentifiées.


## Ce que fournit la migration de lecture QR commerçant

- Ajoute la RPC authentifiée `merchant_get_card_by_qr`, qui retrouve une carte depuis son jeton QR aléatoire.
- La recherche est limitée au commerce actif auquel appartient le membre connecté ; un QR d'un autre commerce ne révèle aucune information client.
- Le scanner utilise la caméra du téléphone ou de l'ordinateur et permet aussi une saisie manuelle du jeton pour les tests.
- Le QR de chaque carte est affiché dans la fiche client. Le jeton QR ne contient aucune donnée personnelle ; il sert uniquement de clé de recherche côté serveur.
- Les points et tampons continuent de passer par les RPC atomiques existantes. Une carte bloquée ne peut pas recevoir d'opération.

## Important : pas encore prêt pour les données réelles

Ces migrations constituent une fondation de schéma et de lecture isolée. Les opérations individuelles, la création de clients et la création de récompenses disposent maintenant de RPC et de Server Actions, mais doivent être testées après application de la migration. L'inscription à un réseau, l'association d'un client local à un membre collectif, le crédit/débit du portefeuille collectif et les échanges de récompenses collectifs restent à développer.

Pour la migration tenant core, vérifier en particulier que les lectures sont isolées entre deux commerces et que les écritures métier ne peuvent pas contourner les opérations serveur. Ne pas utiliser les données réelles avant que ces contrôles soient terminés.

Le commit dans GitHub ne lance pas les migrations. Il faut les exécuter explicitement dans le projet Supabase voulu. Ne jamais coller une clé `service_role` dans le navigateur ou dans une variable `NEXT_PUBLIC_*`.
