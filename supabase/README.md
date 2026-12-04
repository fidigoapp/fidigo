# Fidigo — comprendre la base de données

Ce document explique simplement les tables Supabase de Fidigo et leurs relations.

## 1. Vue d'ensemble

Fidigo est organisé autour du **commerce** (appelé `tenant` dans le code). Chaque commerce possède ses membres, son programme de fidélité, ses clients, ses cartes, ses récompenses et son historique.

Un utilisateur peut être membre d'un commerce. Les données métier sont rattachées à un `tenant_id` pour séparer les commerces.

## 2. Les tables, simplement

| Table | À quoi elle sert | Informations principales |
|---|---|---|
| `profiles` | Profil applicatif d'un utilisateur connecté | `id` (même UUID que `auth.users.id`), nom affiché |
| `tenants` | Un commerce inscrit sur Fidigo | nom, slug, statut (`pending`, `active`, `suspended`) |
| `tenant_members` | Relie un utilisateur à un commerce | commerce, utilisateur, rôle (`owner`, `manager`, `staff`), statut |
| `loyalty_programs` | Programmes de fidélité individuels du commerce | nom, type (`points` ou `stamps`), règle de points, objectif de tampons |
| `customers` | Clients enregistrés chez un commerce | nom, téléphone, commerce |
| `loyalty_cards` | Carte de fidélité d'un client dans un commerce | client, programme, QR token, soldes points/tampons, statut |
| `rewards` | Cadeaux ou avantages proposés par un commerce | programme individuel associé, nom, coût en points et/ou tampons, actif/inactif |
| `loyalty_transactions` | Historique des opérations sur une carte | carte, récompense éventuelle, type, variation de points/tampons, date |
| `platform_admins` | Liste des administrateurs de la plateforme Fidigo | utilisateur autorisé, nom affiché, actif/inactif |
| `platform_admin_audit_logs` | Journal prévu pour tracer les actions d'administration | auteur, action, cible, métadonnées, date |
| `loyalty_networks` | Programmes collectifs créés par Fidigo | nom, slug, type, statut et paramètres |
| `network_merchants` | Commerces partenaires d'un réseau | réseau, commerce, statut du partenariat |
| `network_members` | Clients inscrits à un programme collectif | réseau, nom, téléphone, statut |
| `network_member_customers` | Relie un membre collectif à ses fiches client locales | réseau, membre, commerce, client |
| `network_wallets` | Portefeuille collectif d'un membre | soldes de points/tampons, cumul gagné/dépensé |
| `network_rewards` | Récompenses communes au réseau | coût, stock éventuel, période de validité |
| `network_transactions` | Historique du portefeuille collectif | commerce partenaire, variation, récompense, clé anti-doublon |

> `platform_admins` et `platform_admin_audit_logs` servent à l'administration globale de Fidigo. Elles ne représentent pas les employés d'un commerce.

## 3. Relations entre les tables

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : "possède"
  AUTH_USERS ||--o{ TENANT_MEMBERS : "rejoint"
  TENANTS ||--o{ TENANT_MEMBERS : "a des membres"
  TENANTS ||--o{ LOYALTY_PROGRAMS : "configure"
  TENANTS ||--o{ CUSTOMERS : "enregistre"
  CUSTOMERS ||--o{ LOYALTY_CARDS : "possède"
  LOYALTY_PROGRAMS ||--o{ LOYALTY_CARDS : "définit"
  TENANTS ||--o{ REWARDS : "propose"
  LOYALTY_CARDS ||--o{ LOYALTY_TRANSACTIONS : "génère"
  REWARDS ||--o{ LOYALTY_TRANSACTIONS : "peut être utilisée"
  AUTH_USERS ||--o{ PLATFORM_ADMINS : "peut être"
  AUTH_USERS ||--o{ PLATFORM_ADMIN_AUDIT_LOGS : "effectue"
  LOYALTY_NETWORKS ||--o{ NETWORK_MERCHANTS : "accueille"
  TENANTS ||--o{ NETWORK_MERCHANTS : "participe"
  LOYALTY_NETWORKS ||--o{ NETWORK_MEMBERS : "inscrit"
  NETWORK_MEMBERS ||--o{ NETWORK_MEMBER_CUSTOMERS : "relie"
  CUSTOMERS ||--o{ NETWORK_MEMBER_CUSTOMERS : "associe"
  NETWORK_MEMBERS ||--o| NETWORK_WALLETS : "possède"
  LOYALTY_NETWORKS ||--o{ NETWORK_REWARDS : "propose"
  NETWORK_WALLETS ||--o{ NETWORK_TRANSACTIONS : "génère"
  NETWORK_MERCHANTS ||--o{ NETWORK_TRANSACTIONS : "enregistre"
  NETWORK_REWARDS ||--o{ NETWORK_TRANSACTIONS : "peut être utilisée"
```

**À retenir :**
- `auth.users` est la table d'authentification gérée par Supabase. Elle n'est pas créée par les migrations Fidigo.
- Un commerce peut avoir plusieurs membres et plusieurs programmes individuels.
- Un commerce peut avoir plusieurs clients et plusieurs récompenses. Chaque nouvelle récompense doit être associée à son programme individuel.
- Une carte appartient à un client et à un programme du même commerce.
- Une transaction appartient à une carte du même commerce. Elle peut aussi référencer une récompense.
- Les administrateurs de Fidigo sont gérés séparément des membres des commerces.
- Un réseau collectif appartient à Fidigo et peut accueillir plusieurs commerces partenaires.
- Un membre collectif possède un portefeuille par réseau. Ses fiches client locales peuvent être reliées explicitement à ce membre sans fusionner les données privées des commerces.

## 4. Exemple concret

Imaginons le café **Café Jasmin** :

1. Le propriétaire crée son compte : Supabase Auth ajoute l'utilisateur dans `auth.users`, puis le trigger Fidigo crée son profil dans `profiles`.
2. La fonction `create_merchant_tenant` crée le commerce dans `tenants`, ajoute le propriétaire dans `tenant_members` avec le rôle `owner`, puis crée son programme dans `loyalty_programs`.
3. Le café enregistre un client dans `customers`.
4. Une carte est créée dans `loyalty_cards`. Elle reçoit un `qr_token` aléatoire, distinct des informations personnelles du client.
5. Le café définit un cadeau dans `rewards`.
6. Lorsqu'une opération de fidélité est effectuée, elle devra mettre à jour le solde de la carte et créer une ligne dans `loyalty_transactions`.

## 5. Sécurité et état actuel

- Les tables métier ont la **RLS** activée : un membre actif ne peut lire que les données du ou des commerces dont il est membre.
- Les écritures métier directes depuis le navigateur sont volontairement bloquées dans cette première migration.
- Les ajouts de points/tampons, inscriptions par QR, créations de clients et échanges de récompenses doivent être réalisés par des opérations serveur sécurisées et atomiques avant une utilisation réelle.
- Les rôles `owner`, `manager` et `staff` sont enregistrés, mais les règles de lecture actuelles donnent la lecture des données du commerce à tout membre actif. Les permissions fines par rôle restent à mettre en place avant d'ouvrir l'accès aux employés.
- Les tables d'audit Super Admin sont préparées, mais l'enregistrement automatique des actions d'administration reste à développer.
- Les tables collectives sont créées avec des lectures limitées et sans écritures directes depuis le navigateur. Les opérations d'inscription au réseau, de crédit/débit du portefeuille et d'échange de récompenses doivent encore être implémentées côté serveur.
- Ajouter une migration dans GitHub ne l'exécute pas dans Supabase : les scripts doivent être appliqués explicitement dans le SQL Editor, d'abord en environnement de développement.

## 6. Exemple de fidélité collective

Fidigo crée le réseau **Fidigo Club** dans `loyalty_networks`, puis accepte Café Jasmin et Salon Élégance dans `network_merchants`. Un client s'inscrit au réseau dans `network_members` et obtient un portefeuille dans `network_wallets`. Ses fiches clients propres à chaque commerce peuvent être associées au compte collectif via `network_member_customers`. Quand il gagne ou dépense des points chez un partenaire, une opération est inscrite dans `network_transactions`. Les récompenses communes sont définies dans `network_rewards`.

La carte individuelle d'un commerce reste séparée : ses soldes et son historique ne sont pas automatiquement partagés avec le réseau.

## 7. Où trouver les définitions SQL ?

Les scripts qui créent réellement les tables et leurs contraintes se trouvent dans ce dossier :

- `migrations/20261204160000_platform_admins.sql` : administrateurs Fidigo et journal d'audit.
- `migrations/20261204170000_fidigo_tenant_core.sql` : commerces, membres, fidélité individuelle, clients et transactions.
- `migrations/20261204180000_collective_loyalty_networks.sql` : plusieurs programmes individuels par commerce et programmes collectifs Fidigo.

Pour l'ordre d'installation et les vérifications, lire aussi [../docs/database-migrations.md](../docs/database-migrations.md).
