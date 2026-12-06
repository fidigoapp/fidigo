# Fidigo — guide des migrations Supabase

Ce document décrit les migrations SQL présentes dans `supabase/migrations/`, leur ordre, leur rôle, les fonctions qu'elles ajoutent et les contrôles à effectuer.

> **Important :** une migration enregistrée ou fusionnée dans GitHub n'est pas exécutée automatiquement sur Supabase. L'exécution SQL est une opération séparée, à effectuer dans le projet Supabase voulu.

## Sommaire

- [Avant de commencer](#avant-de-commencer)
- [Ordre des migrations](#ordre-des-migrations)
- [Détail des migrations](#détail-des-migrations)
- [Procédure d'installation](#procédure-dinstallation)
- [Vérifications après installation](#vérifications-après-installation)
- [Sécurité et règles importantes](#sécurité-et-règles-importantes)
- [Fonctionnalités qui restent à développer](#fonctionnalités-qui-restent-à-développer)

## Avant de commencer

1. Vérifier que le dépôt contient bien les fichiers SQL listés ci-dessous dans `supabase/migrations/`.
2. Ouvrir le bon projet dans le tableau de bord Supabase.
3. Prévoir une sauvegarde avant toute intervention sur une base qui contient déjà des données.
4. Lire le contenu de chaque migration avant son exécution.
5. Pour une nouvelle base, appliquer les migrations disponibles dans l'ordre chronologique indiqué. Vérifier la liste ci-dessous : les migrations 17 et 18 sont encore dans la branche de refonte commerciale et ne doivent pas être appliquées tant qu'elles ne sont pas intégrées et validées.
6. Pour une base déjà utilisée, comparer les migrations déjà exécutées avec celles qui restent à appliquer. **Ne pas rejouer une migration déjà exécutée** simplement parce qu'elle apparaît dans cette documentation.

Les migrations utilisent des tables, fonctions, contraintes et politiques RLS qui dépendent des étapes précédentes. Ne pas changer leur ordre.

## Ordre des migrations

| # | Fichier | Rôle principal |
|---:|---|---|
| 1 | `20261204160000_platform_admins.sql` | Administrateurs Fidigo et journal d'audit |
| 2 | `20261204170000_fidigo_tenant_core.sql` | Schéma principal, commerces, clients, cartes, récompenses et isolation |
| 3 | `20261204180000_collective_loyalty_networks.sql` | Programmes multiples et infrastructure des réseaux collectifs |
| 4 | `20261204220000_platform_admin_merchant_management.sql` | Consultation globale et création de commerces par Super Admin |
| 5 | `20261204230000_platform_admin_merchant_status.sql` | Activation et suspension des commerces |
| 6 | `20261205090000_secure_loyalty_operations.sql` | Création de clients/récompenses, points, tampons et échanges sécurisés |
| 7 | `20261205100000_customer_birthdate_email.sql` | Date de naissance et e-mail des clients |
| 8 | `20261205110000_customer_card_status.sql` | Blocage et déblocage des cartes |
| 9 | `20261205120000_reward_management.sql` | Modification, activation, désactivation et suppression sûre des récompenses |
| 10 | `20261205130000_merchant_qr_card_lookup.sql` | Recherche sécurisée d'une carte à partir de son QR |
| 11 | `20261205140000_merchant_branding_settings.sql` | Personnalisation de la marque, paramètres de carte et stockage du logo |
| 12 | `20261205150000_public_customer_enrollment.sql` | Inscription publique par QR et consultation de la carte digitale |
| 13 | `20261205160000_subscription_offers_admin.sql` | Catalogue d'offres, affectations et droits fonctionnels |
| 14 | `20261205170000_super_admin_merchant_workspace.sql` | Accès temporaire Super Admin à un espace commerçant |
| 15 | `20261205180000_subscription_payments.sql` | Factures internes, paiements partiels/complets et annulation auditée |
| 16 | `20261205190000_fix_admin_workspace_tenant_ambiguity.sql` | Correction des fonctions d'accès temporaire Super Admin |
| 17* | `20261205200000_subscription_start_dates_and_access_gate.sql` | Date de début d'abonnement et contrôle d'accès sans offre active (branche PR19) |
| 18* | `20261205210000_automatic_subscription_invoice_generation.sql` | Première facture à l'affectation, génération récurrente mensuelle/annuelle par pg_cron et échéance à J+15 (branche PR19) |\n| 19* | `20261205220000_merchant_contact_phone.sql` | Téléphone de contact du commerce pour le suivi des impayés (branche PR19) |\n| 20* | `20261205230000_commercial_contracts_and_audit.sql` | Tarif contractuel figé, historique des abonnements et journal unifié des opérations commerciales/financières (branche PR19) |
| 21 | `20261206090000_subscription_usage_limits.sql` | Limites de programmes et de clients sur les offres, instantanés contractuels et contrôles de quota PostgreSQL | 
| 22 | `20261206100000_quota_aware_offer_management.sql` | RPC Super Admin pour créer/modifier les offres avec leurs limites numériques ou illimitées |
| 23 | `20261206110000_merchant_primary_program_setup.sql` | Configuration initiale du programme par le commerçant après sa connexion, avec protection des cartes déjà émises |
| 24 | `20261206120000_merchant_loyalty_program_management.sql` | RPC sécurisées pour créer, modifier et activer/désactiver plusieurs programmes indépendants par commerce |
| 25 | `20261206130000_loyalty_program_lifecycle_versions.sql` | Versions de programmes et transitions de fin de vie |
| 26 | `20261206140000_current_program_version_enrollment.sql` | Inscription sur la version courante qui accepte les nouveaux clients |
| 27 | `20261206150000_multi_program_customer_memberships.sql` | Plusieurs cartes par profil client et QR partagé |
| 28 | `20261206160000_web_push_campaigns.sql` | Abonnements Web Push clients, consentement/révocation, campagnes marketing et journal de livraison |
| 29 | `20261206170000_allow_marketing_campaign_offer_feature.sql` | Autorise `marketing_campaigns` dans la liste blanche des fonctionnalités d’offres Super Admin |
| 30 | `20261206180000_sync_offer_feature_entitlements.sql` | Synchronise immédiatement les droits des abonnements lorsque les fonctionnalités d’une offre sont modifiées |
| 31 | `20261206190000_marketing_audience_segments.sql` | Enregistre des segments marketing réutilisables par commerce et expose les RPC sécurisées de création/liste |
| 32 | `20261206200000_fix_merchant_customer_email_validation.sql` | Corrige la validation de l'adresse e-mail dans le RPC de création client multi-programmes |

---

## Détail des migrations

### 1. Administrateurs de la plateforme

**Fichier :** `20261204160000_platform_admins.sql`

Crée les éléments réservés à l'administration centrale de Fidigo :

- `platform_admins` : liste d'autorisation des administrateurs de la plateforme. Chaque entrée est liée à un utilisateur existant de Supabase Auth.
- `platform_admin_audit_logs` : journal destiné à conserver les actions administratives, leur auteur, leur cible, leurs métadonnées et leur date.
- `is_platform_admin()` : fonction qui vérifie si l'utilisateur authentifié figure dans la liste et si son accès est actif.

**Sécurité et accès :**

- RLS est activé sur les deux tables.
- Un administrateur actif peut lire sa propre entrée dans `platform_admins`.
- Les clients anonymes n'ont aucun droit sur cette table.
- Les écritures directes dans les tables d'administration et d'audit sont interdites aux rôles client.
- La fonction de vérification est exécutable par les utilisateurs authentifiés.

**À prévoir hors migration :** le compte Super Admin doit être créé dans Supabase Auth, puis son identifiant doit être ajouté à `platform_admins` par une procédure d'administration de confiance. La migration ne crée pas automatiquement le compte Super Admin.

### 2. Socle multi-commerce Fidigo

**Fichier :** `20261204170000_fidigo_tenant_core.sql`

C'est la fondation du modèle de données individuel de Fidigo.

**Tables créées :**

- `profiles` : profil applicatif lié à un utilisateur Supabase Auth.
- `tenants` : commerces, avec nom, slug unique et statut `pending`, `active` ou `suspended`.
- `tenant_members` : utilisateurs associés à un commerce, avec rôle `owner`, `manager` ou `staff` et statut d'adhésion.
- `loyalty_programs` : programme individuel du commerce, de type `points` ou `stamps`, avec paramètres de points par TND ou objectif de tampons.
- `customers` : clients locaux du commerce, avec nom et téléphone uniques dans ce commerce.
- `loyalty_cards` : cartes de fidélité liées au client et au programme, avec jeton QR UUID aléatoire, soldes points/tampons et statut `active` ou `blocked`.
- `rewards` : récompenses individuelles, avec coût en points ou en tampons.
- `loyalty_transactions` : journal des crédits, tampons, échanges et ajustements.

**Fonctions et automatisations :**

- `handle_new_auth_user()` et le trigger associé créent une ligne de profil lorsqu'un utilisateur est créé dans Supabase Auth.
- `is_active_tenant_member(p_tenant_id)` vérifie l'appartenance active à un commerce. La vérification du statut actif du commerce est renforcée par la migration 5.
- `create_merchant_tenant(p_name, p_slug, p_program_type)` crée un commerce, son propriétaire et son premier programme à partir de l'identité authentifiée. Le navigateur ne choisit pas le propriétaire ni l'identifiant du commerce.

**Sécurité :**

- RLS est activé sur les tables métier.
- Les membres ne peuvent lire que les données de leur commerce selon les politiques définies.
- Les accès directs en écriture sont retirés aux rôles `anon` et `authenticated` sur les tables métier ; la colonne `profiles.display_name` conserve un droit de mise à jour limité.
- Les écritures métier doivent être effectuées par les fonctions serveur sécurisées ajoutées dans les migrations suivantes.

### 3. Programmes multiples et réseaux collectifs

**Fichier :** `20261204180000_collective_loyalty_networks.sql`

Cette migration étend le modèle sans supprimer les cartes, soldes ou transactions individuels existants.

**Évolution des programmes et récompenses individuels :**

- Ajoute un nom aux programmes de fidélité.
- Remplace l'unicité d'un seul programme par commerce par une unicité du nom de programme à l'intérieur du commerce.
- Ajoute `rewards.loyalty_program_id`.
- Associe automatiquement les anciennes récompenses au programme lorsqu'il n'existe qu'un seul programme correspondant. Si plusieurs programmes rendent l'association ambiguë, la valeur peut rester nulle et demande une vérification.
- Ajoute une clé étrangère composite et un index pour rattacher une récompense à un programme du même commerce.

**Tables collectives créées :**

- `loyalty_networks` : réseaux collectifs créés et administrés par Fidigo, avec type de programme, règles, paramètres et statut `draft`, `active`, `paused` ou `archived`.
- `network_merchants` : commerces invités ou admis dans un réseau, avec statut de partenariat.
- `network_members` : identité d'un client dans un réseau. Le téléphone est unique à l'intérieur du réseau, pas à l'échelle de Fidigo.
- `network_member_customers` : lien explicite entre un client local et un membre collectif. Un client local peut être lié à des membres de plusieurs réseaux.
- `network_wallets` : portefeuille collectif d'un membre dans un réseau, avec soldes points/tampons, cumuls et statut.
- `network_rewards` : récompenses proposées par le réseau, avec coûts, stock facultatif, limites de rédemption et période de validité.
- `network_transactions` : journal collectif des opérations, avec clé d'idempotence unique par réseau pour éviter les doublons.

**Sécurité et périmètre :**

- RLS est activé sur toutes les tables collectives.
- Les Super Admins peuvent lire les données collectives prévues par les politiques.
- Les commerces partenaires peuvent lire le catalogue des réseaux et les informations de partenariat autorisées.
- Les commerçants ordinaires ne disposent pas d'un accès de lecture au répertoire des membres collectifs, aux portefeuilles, aux liens inter-commerces ou au journal collectif.
- Les créations de réseaux, invitations, inscriptions, crédits/débits de portefeuilles et échanges collectifs ne sont pas implémentés par cette migration : ces opérations sont réservées à de futures actions serveur de confiance.

### 4. Gestion des commerces par Super Admin

**Fichier :** `20261204220000_platform_admin_merchant_management.sql`

Ajoute des politiques de lecture permettant aux Super Admins authentifiés d'inspecter les données nécessaires à l'administration :

- profils et membres des commerces ;
- commerces et programmes de fidélité ;
- clients, cartes, récompenses et transactions individuelles.

Ajoute la fonction sécurisée :

- `admin_create_merchant(...)` : crée dans une seule transaction un commerce, l'adhésion `owner`, son programme de fidélité et une entrée dans le journal d'audit.
- La fonction vérifie que l'appelant est un Super Admin actif.
- Le commerce est créé avec le statut initial `pending`.
- Les paramètres du programme sont validés : type points/tampons, nom, points par TND et objectif de tampons.

**Limite importante :** `p_owner_user_id` doit déjà correspondre à un utilisateur Supabase Auth existant. Cette fonction ne crée pas de compte Auth, n'envoie pas de SMS et ne configure pas de mot de passe. La création du compte propriétaire doit être réalisée par un mécanisme serveur de confiance avant l'appel RPC.

### 5. Activation et suspension des commerces

**Fichier :** `20261204230000_platform_admin_merchant_status.sql`

Renforce la fonction `is_active_tenant_member(p_tenant_id)` pour vérifier simultanément :

- que l'utilisateur connecté est membre du commerce ;
- que son adhésion est active ;
- que le commerce lui-même est actif.

Ajoute la fonction :

- `admin_set_merchant_status(p_tenant_id, p_status)` : permet à un Super Admin actif de passer un commerce en `active` ou `suspended`.
- Le commerce est verrouillé pendant le changement pour éviter des mises à jour concurrentes.
- Le statut précédent et le nouveau statut sont enregistrés dans `platform_admin_audit_logs`.

**Conséquence :** la suspension bloque l'accès des membres ordinaires aux données tenant-scoped protégées par `is_active_tenant_member`. Elle ne supprime pas les clients, les cartes, les soldes ou les historiques. La réactivation rétablit l'accès si l'adhésion du membre est toujours active.

### 6. Opérations individuelles de fidélité sécurisées

**Fichier :** `20261205090000_secure_loyalty_operations.sql`

Prépare les récompenses en les associant au programme individuel du commerce, puis ajoute les RPC utilisées par les Server Actions.

**Fonctions ajoutées :**

- `merchant_create_customer(p_full_name, p_phone)` : crée un client et sa carte dans le commerce et le programme actifs de l'utilisateur connecté.
- `merchant_create_reward(p_name, p_description, p_cost)` : crée une récompense dans le programme actif ; le coût est enregistré dans la colonne points ou tampons selon le type du programme.
- `merchant_add_points(p_loyalty_card_id, p_points, p_note)` : crédite les points d'une carte.
- `merchant_add_stamp(p_loyalty_card_id, p_note)` : ajoute un tampon.
- `merchant_redeem_reward(p_loyalty_card_id, p_reward_id, p_note)` : échange une récompense active et débite le solde correspondant.

**Contrôles effectués par les RPC :**

- utilisateur authentifié obligatoire ;
- commerce et adhésion actifs ;
- carte appartenant au commerce du membre et carte active ;
- programme actif et de type correspondant à l'opération ;
- récompense active, appartenant au même commerce et au même programme ;
- coût et quantité valides, solde suffisant pour un échange.

**Atomicité :**

- Les opérations verrouillent les lignes concernées avec `FOR UPDATE`.
- La modification du solde et l'insertion de la transaction sont exécutées dans la même transaction SQL.
- Si une validation échoue, l'opération est annulée ; le solde ne doit pas être modifié seul.
- Les fonctions sont retirées à `public` et `anon`, puis accordées au rôle `authenticated`.

Le navigateur ne doit jamais envoyer un `tenant_id` comme preuve d'autorisation ni modifier directement les soldes. Les Server Actions doivent appeler ces RPC avec la session de l'utilisateur.

### 7. Date de naissance et e-mail des clients

**Fichier :** `20261205100000_customer_birthdate_email.sql`

- Ajoute `customers.birth_date` et `customers.email`. Les deux colonnes sont nullable pour conserver la compatibilité des clients existants.
- Remplace l'ancienne fonction à deux paramètres `merchant_create_customer(text, text)` par une version acceptant le nom, le téléphone, une date de naissance et un e-mail facultatif.
- Le téléphone est normalisé : espaces et tirets sont retirés, le préfixe `+216` est accepté, puis le numéro doit contenir huit chiffres.
- La date, lorsqu'elle est fournie, ne peut pas être future ni antérieure au 1er janvier 1900.
- L'e-mail, lorsqu'il est fourni, est normalisé en minuscules et contrôlé avant insertion.
- Le commerce et le programme sont toujours déterminés depuis l'utilisateur authentifié ; la fonction crée également la carte de fidélité.

**Compatibilité :** les anciennes fiches restent valides puisque les nouvelles colonnes sont facultatives au niveau SQL. Le formulaire de l'application peut appliquer des règles de saisie plus strictes que la base.

### 8. Blocage et déblocage des cartes

**Fichier :** `20261205110000_customer_card_status.sql`

Ajoute :

- `merchant_set_loyalty_card_status(p_loyalty_card_id, p_status)` : permet au membre actif du commerce propriétaire de passer une carte à `active` ou `blocked`.
- La fonction vérifie l'authentification, le statut du commerce et l'appartenance active du membre.
- La ligne de carte est verrouillée pendant la modification.

Le blocage ne supprime ni le client, ni la carte, ni les soldes, ni l'historique. Les RPC de crédit de points, d'ajout de tampon et d'échange de récompense exigent déjà une carte active : une carte bloquée ne peut donc pas effectuer ces opérations. Le changement de statut doit passer par la RPC, jamais par une mise à jour directe depuis le navigateur.

### 9. Gestion des récompenses

**Fichier :** `20261205120000_reward_management.sql`

Ajoute deux fonctions :

- `merchant_update_reward(p_reward_id, p_name, p_description, p_cost, p_is_active)` : modifie le nom, la description, le coût et le statut d'une récompense du commerce authentifié. Le coût est enregistré dans la bonne colonne selon le type du programme.
- `merchant_delete_reward(p_reward_id)` : supprime une récompense uniquement si aucune transaction ne la référence.

**Règle de conservation de l'historique :** si une récompense a déjà été utilisée, la suppression est refusée. Il faut la désactiver avec `is_active = false` pour la retirer des récompenses proposées sans perdre les anciennes transactions.

Les deux fonctions vérifient l'utilisateur, le commerce actif et l'appartenance de la récompense au commerce. Elles sont exécutables par les utilisateurs authentifiés et non par les utilisateurs anonymes.

### 10. Recherche de carte par QR côté commerçant

**Fichier :** `20261205130000_merchant_qr_card_lookup.sql`

Ajoute la RPC :

- `merchant_get_card_by_qr(p_qr_token)` : recherche une carte depuis le jeton QR UUID de la carte.

La fonction retourne uniquement les informations nécessaires à l'écran de scan :

- identifiant de la carte ;
- nom et téléphone du client ;
- solde de points et de tampons ;
- statut de la carte ;
- type de programme et objectif de tampons.

**Contrôle d'accès :**

- une session authentifiée est obligatoire ;
- le commerce doit être actif ;
- le membre connecté doit avoir une adhésion active à ce commerce ;
- le jeton doit correspondre à une carte de ce commerce.

Un QR appartenant à un autre commerce ne doit pas révéler les informations du client. Le jeton QR est un identifiant aléatoire, pas un espace de stockage de données personnelles.

Le composant de scan utilise la caméra avec `html5-qrcode` et propose une saisie manuelle de secours. La lecture QR identifie la carte ; l'ajout de points ou de tampons reste effectué par les RPC atomiques de la migration 6. Une carte bloquée peut être identifiée, mais ne peut pas recevoir d'opération de fidélité.

### 11. Personnalisation de la marque commerçant

**Fichier :** `20261205140000_merchant_branding_settings.sql`

Ajoute les paramètres de personnalisation du commerce et les politiques de stockage nécessaires au logo. Les paramètres incluent les couleurs, le style de carte et certains textes de l'expérience client.

### 12. Inscription publique et carte digitale

**Fichier :** `20261205150000_public_customer_enrollment.sql`

Ajoute les fonctions publiques contrôlées permettant de charger la configuration d'inscription, d'enregistrer un client depuis le parcours QR et de consulter une carte digitale via son jeton public. Le lien de carte doit être traité comme un secret : toute personne qui le possède peut l'ouvrir.

### 13. Offres et droits fonctionnels

**Fichier :** `20261205160000_subscription_offers_admin.sql`

Ajoute le catalogue des offres standards et personnalisées, les affectations aux commerces, le suivi de la périodicité et les fonctions d'administration. Les droits fonctionnels sont évalués à partir de l'offre affectée et vérifiés côté serveur. Les quotas numériques ne doivent pas être considérés comme opérationnels sans contrôle de consommation dédié.

### 14. Espace commerçant temporaire pour le support

**Fichier :** `20261205170000_super_admin_merchant_workspace.sql`

Ajoute les fonctions permettant à un Super Admin d'ouvrir un accès de support limité dans le temps à un commerce, de changer de commerce et de fermer la session. L'administrateur conserve son identité ; il ne se connecte pas avec les identifiants du commerçant. Les actions sont journalisées.

### 15. Facturation et paiements manuels

**Fichier :** `20261205180000_subscription_payments.sql`

Ajoute les enregistrements internes de facturation et de paiement :
- création d'une facture pour une période d'abonnement ;
- calcul serveur du prix à partir de l'offre et de la remise ;
- paiements en espèces ou par virement ;
- paiements partiels et complets ;
- calcul du solde restant ;
- annulation d'un paiement avec motif et audit.

Ces factures sont des outils internes de suivi et ne constituent pas des factures fiscales. Cette migration initiale introduisait une création manuelle ; la migration 18 la remplace par la génération automatique à l'affectation et à chaque cycle. Aucun paiement en ligne ni prélèvement automatique n'est ajouté.

### 16. Correction de l'accès temporaire

**Fichier :** `20261205190000_fix_admin_workspace_tenant_ambiguity.sql`

Remplace les fonctions de gestion de l'espace commerçant temporaire afin de qualifier les références SQL ambiguës rencontrées dans les fonctions d'administration. À appliquer après la migration 15, dans l'ordre chronologique, si elle n'a pas déjà été exécutée.

### 17. Date de début et accès conditionné à une offre

**Fichier :** `20261205200000_subscription_start_dates_and_access_gate.sql`

**État :** migration présente dans la branche de travail de la PR19 ; ne pas la considérer comme intégrée à main tant que la PR n'est pas fusionnée.

Cette migration :
- ajoute la date de début `starts_on` à l'affectation d'abonnement ;
- remplace la RPC d'affectation pour accepter la périodicité et la date de début ;
- tient compte de la date de début dans le calcul des droits ;
- rend le tableau de bord obligatoire dans les offres ;
- retire les affectations à l'offre technique de transition afin que chaque commerce ait une offre commerciale visible.

**Impact à anticiper :** après son application, les commerces existants qui n'ont pas reçu d'offre commerciale valide peuvent perdre l'accès à leur back-office. Attribuer et vérifier les offres des commerces existants avant d'appliquer cette migration sur une base en service.

---

### 30. Synchronisation des fonctionnalités des offres

**Fichier :** `20261206180000_sync_offer_feature_entitlements.sql`

Lorsqu'un Super Admin modifie la liste des fonctionnalités d'une offre :
- une offre standard met à jour les droits contractuels de tous les commerces qui lui sont actuellement abonnés ;
- une offre personnalisée ne met à jour que le commerce auquel elle est affectée ;
- les droits sont mis à jour dans `tenant_subscriptions.contract_features`, qui est la source utilisée par le contrôle d'accès commerçant ;
- chaque synchronisation ajoute une entrée à l'historique d'abonnement et au journal commercial.

Cette synchronisation ne modifie pas le prix, la remise, la périodicité, la date de début ni les factures existantes. Elle concerne les changements de la liste des fonctionnalités (`features`). Une offre désactivée du catalogue ne retire pas, à elle seule, les droits des contrats existants.

### 31. Segments d'audience marketing réutilisables

**Fichier :** `20261206190000_marketing_audience_segments.sql`

Cette migration ajoute `marketing_segments`, une table isolée par commerce. Les commerçants autorisés peuvent enregistrer un ciblage sous un nom, puis le réutiliser lors de la création d'une campagne. Les règles de ciblage restent stockées dans le filtre JSON de la campagne ; le moteur Edge Function les applique au moment de l'envoi.

La table n'est pas directement accessible depuis le navigateur : la création et la liste passent par des RPC `SECURITY DEFINER` qui vérifient le membre, le commerce actif et le droit `marketing_campaigns`.

## Procédure d'installation

Pour une **nouvelle base de développement** :

1. Ouvrir le projet dans Supabase Dashboard.
2. Aller dans **SQL Editor** et créer une nouvelle requête.
3. Ouvrir le premier fichier SQL dans GitHub ou dans le dépôt local.
4. Copier le contenu complet du fichier dans SQL Editor et exécuter la requête.
5. Vérifier que Supabase indique que la requête s'est terminée sans erreur.
6. Passer au fichier suivant, dans l'ordre du tableau.
7. En cas d'erreur, arrêter la séquence et corriger le problème avant de continuer. Ne pas exécuter les migrations suivantes sur une base dont l'étape précédente a échoué.

Pour une **base déjà en service** :

1. Faire une sauvegarde.
2. Identifier précisément les migrations déjà appliquées.
3. Exécuter uniquement les migrations manquantes, dans l'ordre.
4. Ne pas supposer qu'un fichier est appliqué parce qu'il existe dans GitHub ou parce qu'une Pull Request est fusionnée.

## Vérifications après installation

Effectuer les contrôles suivants dans un environnement de développement avant d'utiliser des données réelles.

### Schéma et fonctions

- Vérifier que les tables individuelles existent : `profiles`, `tenants`, `tenant_members`, `loyalty_programs`, `customers`, `loyalty_cards`, `rewards`, `loyalty_transactions`.
- Vérifier que les tables Super Admin existent : `platform_admins`, `platform_admin_audit_logs`.
- Vérifier que les tables collectives existent : `loyalty_networks`, `network_merchants`, `network_members`, `network_member_customers`, `network_wallets`, `network_rewards`, `network_transactions`.
- Vérifier la présence des RPC introduites par les migrations de fidélité et d'administration, notamment `merchant_create_customer`, `merchant_add_points`, `merchant_add_stamp`, `merchant_redeem_reward`, `merchant_set_loyalty_card_status`, `merchant_update_reward`, `merchant_delete_reward`, `merchant_get_card_by_qr`, `merchant_get_feature_access`, `generate_due_subscription_invoices`, `admin_record_subscription_payment` et `admin_void_subscription_payment`.
- Vérifier que RLS est activé sur les tables concernées.

### Scénarios fonctionnels

- Créer deux commerces de test avec deux comptes commerçants distincts.
- Vérifier qu'un commerçant ne peut pas lire les clients, cartes, récompenses ou transactions de l'autre commerce.
- Créer un client et vérifier la création de sa carte.
- Tester un programme points : créditer des points, vérifier le solde et l'historique, puis tester un échange avec solde suffisant et insuffisant.
- Tester un programme tampons : ajouter un tampon et vérifier le solde et l'historique.
- Bloquer une carte et vérifier que les opérations de crédit et d'échange sont refusées ; la débloquer ensuite.
- Désactiver une récompense et vérifier qu'elle n'est plus proposée et qu'elle ne peut plus être échangée.
- Tenter de supprimer une récompense déjà utilisée et vérifier que la suppression est refusée.
- Scanner le QR d'une carte du commerce connecté et vérifier l'affichage du bon client.
- Scanner le QR d'un autre commerce et vérifier qu'aucune donnée client n'est retournée.
- Tester la caméra sur téléphone et ordinateur dans un contexte HTTPS, avec autorisation caméra, ainsi que la saisie manuelle de secours.
- Vérifier l'activation et la suspension d'un commerce avec un compte Super Admin.

## Sécurité et règles importantes

- Ne jamais faire confiance à un `tenant_id` envoyé par le navigateur. Les RPC doivent déterminer le commerce depuis `auth.uid()`, la carte ou la ressource concernée.
- Ne jamais modifier directement depuis le navigateur les soldes, les transactions, le statut d'une carte ou les données d'une récompense protégées par les RPC.
- Ne jamais exposer la clé Supabase `service_role` dans le navigateur, dans une variable `NEXT_PUBLIC_*`, dans GitHub ou dans un message.
- Ne jamais utiliser un QR code comme conteneur de nom, téléphone, e-mail ou autre donnée personnelle. Il transporte uniquement le jeton aléatoire.
- Conserver les transactions historiques : désactiver une récompense utilisée au lieu de la supprimer.
- La suspension d'un commerce doit bloquer son accès sans supprimer ses données.
- Les fonctions `SECURITY DEFINER` doivent conserver un `search_path` contrôlé et des droits d'exécution limités aux rôles nécessaires.
- En cas d'erreur SQL, partager uniquement le texte de l'erreur, jamais de mot de passe, clé API ou contenu de fichier d'environnement.

## Fonctionnalités qui restent à développer

Les migrations créent une partie de la structure nécessaire aux réseaux collectifs, mais ne fournissent pas encore les opérations métier collectives. Restent notamment à développer :

- création et administration des réseaux par Fidigo ;
- invitation et adhésion des commerces partenaires ;
- inscription et consentement des membres collectifs ;
- association sécurisée entre une fiche client locale et un membre collectif ;
- crédit, débit, expiration et échange de récompenses sur les portefeuilles collectifs ;
- actions serveur atomiques et interfaces de gestion correspondantes.

Les migrations ne remplacent pas les tests applicatifs. Le build Next.js, le lint, les tests automatisés, les contrôles RLS réels et les essais de caméra doivent être exécutés dans l'environnement du projet avant le lancement en production.


## Migration 18 — génération automatique des factures d'abonnement

**Fichier :** `20261205210000_automatic_subscription_invoice_generation.sql`

Cette migration dépend de la migration 17 et automatise les échéances :

- ajoute `subscription_invoices.generation_source` (`assignment`, `recurring` ou `manual`) pour identifier l'origine de chaque facture ;
- remplace `admin_assign_subscription_offer(...)` afin de créer la première facture dans la même transaction que l'affectation ;
- calcule une période mensuelle ou annuelle avec une fin inclusive ;
- fixe la date limite au quinzième jour après la fin de période ;
- ajoute `generate_due_subscription_invoices()` pour créer les périodes suivantes à partir du lendemain de la dernière période facturée ;
- installe un job Supabase `pg_cron` quotidien à 00:10 UTC (heure de Tunis prise en compte dans le calcul métier) ;
- continue les générations malgré les factures impayées et évite les doublons grâce à l'unicité commerce/période ;
- refuse une nouvelle affectation dont la période initiale chevaucherait une période déjà facturée, afin d'éviter une double facturation.

La fonction planifiée est inaccessible aux rôles `anon` et `authenticated`. Le job Cron l'exécute côté base. Les montants sont calculés depuis l'offre active côté PostgreSQL. La génération de factures ne prélève aucun paiement et ne suspend pas le commerce.

**Déploiement :** appliquer après la migration 17, puis vérifier dans Supabase Cron que `fidigo-generate-subscription-invoices-daily` est actif. Tester d'abord dans un projet de développement. Une migration présente dans GitHub ne prouve ni son exécution ni le fonctionnement du job.


## 21. Contrats commerciaux, historique et journal des opérations

**Fichier :** `20261205230000_commercial_contracts_and_audit.sql` (branche PR19, après la migration 19).

Cette migration renforce trois fondations :

### Tarif contractuel figé
- `tenant_subscriptions.contract_offer_name`, `contract_features`, `contract_amount` et `contract_discount_percent` conservent le nom, les fonctionnalités, le tarif et la remise convenus lors de l'affectation. Modifier le catalogue ne change pas silencieusement les droits fonctionnels ni le prix des abonnements existants.
- Les nouvelles factures automatiques utilisent cet instantané contractuel et non le tarif courant du catalogue.
- Une modification du prix public d'une offre ne modifie donc pas silencieusement le prix des abonnements déjà affectés.
- Les factures historiques ne sont pas recalculées ni modifiées par cette migration.
- Les contrats existants sont initialisés à partir de l'offre actuellement affectée lorsque ses données sont disponibles. Les contrats sans offre correspondante doivent être contrôlés avant la mise en service.

### Historique des abonnements
- `tenant_subscription_history` conserve les instantanés avant/après d'une affectation ou d'un changement d'offre.
- L'historique identifie le commerce, l'abonnement, le type d'événement, l'administrateur et la date.
- Une répétition exacte d'une affectation déjà facturée est traitée comme une opération idempotente et ne crée pas une nouvelle facture.\n- La désactivation d'une offre la retire des nouvelles affectations, mais ne coupe pas les droits ni la facturation des contrats existants. L'affectation d'une nouvelle offre exige toujours une offre active.

### Journal commercial unifié
- `commercial_operation_logs` conserve le résultat (`ok`, `ko`, `review`, `system_error`), l'action, le commerce, l'administrateur, le motif, le message, les détails et une référence de corrélation.
- Les créations et mises à jour de factures et de paiements sont journalisées automatiquement par des triggers SQL.
- `admin_log_commercial_operation(...)` permet au serveur d'enregistrer un refus ou une erreur après l'échec de la transaction métier. Il est réservé aux Super Admins.\n- `admin_record_subscription_payment(...)` exige désormais une clé d'idempotence unique : une répétition de la même requête retourne le paiement déjà créé, tandis que la réutilisation de la clé pour un autre paiement est refusée.\n- Une période de facture reste réservée même si la facture est annulée. La migration vérifie d'abord qu'il n'existe pas plusieurs factures pour une même période ni des périodes qui se chevauchent pour un commerce, y compris parmi les factures annulées ; si une incohérence existe, elle s'arrête pour demander une réconciliation manuelle. Une affectation ne peut pas réutiliser silencieusement une période annulée. La date d'ancrage mensuelle/annuelle (jour initial, par exemple le 31) est conservée pour éviter la dérive des cycles après février ou un mois de 30 jours.\n- `admin_upsert_and_assign_custom_subscription_offer(...)` crée/modifie une offre personnalisée et réalise son affectation ainsi que sa première facture dans une seule transaction : en cas d'échec, l'ensemble est annulé.
- Les journaux sont consultables par les Super Admins via RLS ; aucune écriture directe depuis le navigateur n'est autorisée.

**État de l'interface :** le panneau « Journal des opérations commerciales » est affiché dans l'écran Abonnements et paiements et présente les 100 événements les plus récents, avec résultat, commerce, action, date, motif et détails. Les validations de formulaire d'offre, les opérations d'activation/désactivation/suppression d'offre, les affectations d'abonnement et les opérations d'enregistrement/annulation de paiement transmettent leurs résultats et certains refus au journal via `admin_log_commercial_operation(...)`.\n\n**Limites restantes :** l'instrumentation n'est pas encore exhaustive pour toutes les actions (activation/désactivation/suppression d'offre, toutes les erreurs de validation et événements d'accès). La table `commercial_invoice_generation_runs` conserve le résultat des exécutions quotidiennes (commerces vérifiés, factures créées, commerces en erreur, durée et résumé). Le panneau Super Admin affiche les métriques de la dernière exécution et signale une absence de run depuis plus de 36 heures. Les dix dernières exécutions sont chargées pour cette vue. Les erreurs sont isolées par commerce afin qu'une défaillance n'empêche pas le traitement des autres abonnements. Les alertes externes lorsqu'un job ne s'exécute plus et la corrélation bout en bout restent à livrer.

**Ordre :** appliquer après les migrations 17, 18 et 19, uniquement après intégration de la PR #19 et vérification de l'état réel de la base. Ne pas rejouer une migration déjà exécutée.


Le trigger de journalisation des paiements utilise une expression `CASE` SQL sur plusieurs lignes (pas des séquences littérales `\\n`). Si une ancienne copie de la migration 20 a été copiée avant le correctif du 5 décembre 2026, reprendre la version actuelle de la branche avant exécution.
### 21. Quotas d'utilisation des abonnements

**Fichier :** `20261206090000_subscription_usage_limits.sql`

- Ajoute `max_programs` et `max_customers` au catalogue `subscription_offers`.
- Ajoute `contract_max_programs` et `contract_max_customers` à `tenant_subscriptions` et copie les limites lors de l'affectation.
- `NULL` signifie illimité ; les limites sont des entiers strictement positifs.
- Un trigger contrôle le nombre de clients distincts dans `customers`, tous programmes confondus.
- Un trigger contrôle le nombre total de programmes, actifs ou désactivés.
- Les contrôles sont faits dans PostgreSQL et sérialisés par commerce pour empêcher les dépassements concurrents. La RPC `merchant_get_usage_limits()` expose uniquement les deux plafonds à l'espace commerçant sans ouvrir la table des abonnements.
- La définition SQL de `merchant_get_usage_limits()` utilise un délimiteur dollar `$` correctement apparié. Si une ancienne copie de cette migration a échoué dans SQL Editor, reprendre le fichier corrigé de la branche avant de la réexécuter.

### 22. Gestion des offres avec quotas

**Fichier :** `20261206100000_quota_aware_offer_management.sql`

Ajoute les RPC Super Admin qui enregistrent les deux limites avec l'offre. La création d'une offre personnalisée et son affectation initiale restent atomiques. Les anciens RPC restent présents pour compatibilité ; l'interface actuelle utilise les nouvelles signatures avec quotas.


### 23. Configuration du premier programme par le commerçant

**Fichier :** `20261206110000_merchant_primary_program_setup.sql`

Ajoute la RPC authentifiée `merchant_update_primary_loyalty_program`. Le commerce est résolu depuis l'adhésion de l'utilisateur connecté ; aucun identifiant de commerce n'est fourni par le navigateur. Le commerçant configure le nom, le mode points/tampons, les paramètres et la description de la récompense du programme initial. La colonne `setup_completed_at` permet d'afficher une invitation de configuration sur le tableau de bord lors de la première connexion. Le type du programme ne peut plus être changé après l'émission d'une carte client.



### 24. Gestion des programmes de fidélité par le commerçant

**Fichier :** `20261206120000_merchant_loyalty_program_management.sql`

Ajoute trois RPC réservées aux membres authentifiés ayant le rôle propriétaire ou gestionnaire d'un commerce actif :

- `merchant_create_loyalty_program(...)` : crée un programme et vérifie les droits fonctionnels `program` et `program_points` ou `program_stamps`. Le trigger de quota de la migration 21 continue d'appliquer le plafond contractuel à l'insertion.
- `merchant_update_loyalty_program(...)` : modifie les règles d'un programme précis appartenant au commerce authentifié. Le type points/tampons ne peut pas changer si des cartes ou des récompenses existent déjà.
- `merchant_set_loyalty_program_status(...)` : active ou désactive un programme sans supprimer ses cartes, soldes, récompenses ou transactions. Les programmes désactivés restent comptabilisés dans le quota.

Les identifiants de commerce ne sont jamais fournis par le navigateur comme preuve d'autorisation. Chaque RPC résout le commerce depuis l'adhésion active. La migration ne doit être exécutée qu'une fois, après la migration 23.


### 25. Familles, versions et transition des programmes

**Fichier :** `20261206130000_loyalty_program_lifecycle_versions.sql`

- Ajoute l'identifiant de famille, le numéro de version, l'état de cycle de vie, l'acceptation des nouvelles adhésions et la date de fin de transition.
- Les programmes existants deviennent chacun la version 1 de leur propre famille.
- Le quota de programmes compte désormais les familles distinctes ; créer une nouvelle version ne consomme pas un emplacement supplémentaire.
- `merchant_create_loyalty_program_version(...)` verrouille l'ancienne version, la place en transition, crée la suivante et copie les récompenses uniquement si le mode points/tampons reste identique. Un changement de mode exige de redéfinir les récompenses.
- `merchant_start_loyalty_program_closure(...)` lance une transition de 1 à 90 jours (30 par défaut).
- Une tâche pg_cron clôture les transitions échues toutes les cinq minutes. Un trigger sur les transactions refuse aussi les opérations après la date limite, même si le job est retardé.
- Un trigger interdit de modifier en place les règles principales d'une version qui possède des cartes ou récompenses ; il faut créer une nouvelle version.

### 26. Inscription sur la version courante

**Fichier :** `20261206140000_current_program_version_enrollment.sql`

- Les inscriptions publiques et les ajouts manuels choisissent uniquement une version active qui accepte les nouvelles adhésions, en privilégiant la plus récente.
- La création de récompense cible la version courante.
- La consultation de carte expose le numéro de version, l'état et la date de transition.
- La désactivation/réactivation manuelle est synchronisée avec l'état de cycle de vie et interdit de réactiver une ancienne version lorsqu'une autre version de la même famille est active.

**Ordre :** migration 26 après migration 25, elle-même après les migrations 21 à 24. Ne pas appliquer avant d'avoir confirmé l'état réel de ces migrations dans Supabase.

### 27. Adhésions multiples et QR client unique

**Fichier :** `20261206150000_multi_program_customer_memberships.sql`

- Ajoute un `qr_token` et un `public_token` au profil client : un seul QR et un seul lien privé par client et commerce.
- Conserve les anciens jetons des cartes pour reconnaître les QR et liens déjà distribués.
- Autorise plusieurs cartes indépendantes pour un même client, une par programme/version ; les soldes, récompenses et historiques restent séparés.
- Supprime la contrainte historique « un programme par commerce » si elle est encore présente.
- L'inscription publique expose le catalogue des programmes actifs acceptant de nouveaux membres et exige la sélection d'au moins un programme. Si aucun programme n'est ouvert, la page affiche un message explicite et bloque la création.
- L'ajout manuel utilise la même sélection multi-programmes et réutilise un profil existant du commerce pour ajouter uniquement les adhésions manquantes.
- Le QR du client retrouve son profil et toutes ses cartes ; le scanner doit sélectionner une carte avant toute opération.
- La page carte publique affiche les cartes du client sous un même lien et un QR partagé.
- Les règles de points/tampons restent modifiables tant qu'aucune carte client n'a été créée ; le catalogue de récompenses seul ne verrouille plus les règles.

**Correction SQL :** les deux fonctions PL/pgSQL de cette migration utilisent maintenant les délimiteurs `$` correctement ouverts et fermés. Cette correction règle l'erreur de syntaxe `syntax error at or near "$"` signalée à la ligne 71.

**Ordre :** migration 27 après les migrations 21 à 26. Elle remplace les signatures RPC de création client et de lecture QR ; vérifier les migrations précédentes avant exécution. Le SQL présent dans Git n'est pas la preuve qu'il a été appliqué dans Supabase.


### 28. Web Push et campagnes marketing

**Fichier :** `20261206160000_web_push_campaigns.sql`

- Stocke les abonnements navigateur des clients par commerce, avec clés Web Push, date de consentement et révocation.
- Ajoute les campagnes avec titre, message, URL HTTPS, filtre d'audience, date programmée et statut.
- Conserve un journal de livraison par campagne et abonnement, avec état, réponse fournisseur et erreur.
- Ajoute les RPC publiques d'inscription/révocation d'un abonnement à partir du jeton privé client.
- Ajoute les RPC commerçant de création/modification et d'annulation, limitées aux rôles owner/manager et au droit `marketing_campaigns`.
- Les tables ne sont pas directement accessibles depuis le navigateur ; les opérations passent par les RPC et le service d'envoi de confiance.

**Important :** cette migration fournit le schéma et les RPC de base. L'envoi effectif nécessite encore le service Web Push, les clés VAPID, le Service Worker, l'interface client de consentement, l'interface de campagne et le worker de planification.

**Ordre :** migration 28 après migration 27. Elle utilise `customers.public_token` créé par la migration 27.


**Distribution Web Push :** la migration crée les données et RPC, mais le service d'envoi est l'Edge Function `supabase/functions/send-push-campaign/index.ts`. Voir `docs/web-push-campaigns.md` pour les clés VAPID, le déploiement et l'ordonnanceur des campagnes programmées.

**Correctif SQL :** les commandes `GRANT` et `REVOKE` de cette migration sont séparées par de vrais retours à la ligne. Si une ancienne copie contient les caractères littéraux `\n`, reprendre le fichier corrigé de la branche avant exécution. La correction ne change pas les droits accordés ; elle rétablit uniquement la syntaxe SQL.


## Dépannage — création manuelle d'un client

L'action commerçant `merchant_create_customer` utilise la signature multi-programmes de la migration 27 :

```sql
public.merchant_create_customer(text, text, date, text, uuid[])
```

La migration 27 doit donc être appliquée après les migrations 21 à 26 avant de déployer l'interface qui envoie la date de naissance, l'e-mail et la liste des programmes sélectionnés. Si l'application retourne une erreur PostgREST `PGRST202` ou indique que la fonction est introuvable, vérifier dans Supabase que la migration 27 a bien été exécutée et que le cache de schéma PostgREST est actualisé. Ne pas remplacer cette RPC par l'ancienne signature à deux paramètres : cela supprimerait la sélection multi-programmes.

L'action serveur valide le nom, le téléphone tunisien, la date de naissance, l'e-mail et les identifiants des programmes. Les erreurs connues (numéro déjà inscrit, quota atteint, absence de programme ouvert, droits de l'offre, migration manquante) sont maintenant traduites en messages explicites. Les détails SQL restent dans les journaux serveur et ne sont pas exposés au navigateur.

**Test fonctionnel à effectuer après application de la migration 27 :** créer un nouveau client avec un numéro tunisien inédit, une date valide et un programme actif sélectionné ; vérifier qu'une ligne `customers` et une carte par programme sélectionné sont créées. Refaire le test avec le même numéro et vérifier que l'application propose de retrouver le client existant plutôt que de créer un doublon. Tester enfin un programme qui n'accepte plus les nouvelles adhésions et vérifier le refus explicite.



### 32. Correctif de validation de l'e-mail lors de l'ajout manuel d'un client

**Fichier :** `20261206200000_fix_merchant_customer_email_validation.sql`

Corrige l'expression régulière PostgreSQL de la RPC `merchant_create_customer(text,text,date,text,uuid[])`. La version précédente échappait deux fois le point du domaine e-mail, ce qui pouvait rejeter une adresse pourtant valide et faire échouer toute la création du client lorsque le champ e-mail était renseigné. La migration redéfinit la même RPC et conserve ses contrôles d'accès, de quota, de programmes actifs et d'adhésions multiples.

**Ordre :** appliquer après la migration 27. Sur un environnement neuf, utiliser directement la version corrigée de la migration 27 puis appliquer aussi la migration 32 pour garantir le même état que les environnements déjà migrés.

### Migration 33 — `20261206210000_public_marketing_notification_page.sql`

À appliquer après les migrations précédentes de la branche. Ajoute la RPC publique `public_get_marketing_campaign_notification(uuid)`, qui retourne uniquement le titre, le message et l'identité du commerce pour une campagne envoyée ou partiellement envoyée. Elle ne retourne jamais les filtres d'audience, les abonnés ou les données de livraison. La page `/fr/notification/[campaignId]` l'utilise pour afficher le contenu d'une notification sans authentification.


## Migration 34 — Archivage des campagnes marketing

`20261206220000_archive_marketing_campaigns.sql` ajoute `archived_at` aux campagnes, expose l’état d’archivage dans la RPC de liste et ajoute deux RPC commerçant sécurisées pour archiver/restaurer les campagnes terminées. À appliquer après la migration 33 (page publique de notification marketing). L’archivage ne supprime pas les campagnes ni leurs journaux de livraison.

## Migration 35 — Centre d’aide commerçant et CMS Super Admin

`20261207090000_help_center.sql` crée les tables `help_categories` et `help_articles`, leurs index de recherche, les politiques RLS et la fonction `is_fidigo_platform_admin()`. Elle insère 9 catégories, 20 guides et 7 FAQ initiaux. Les articles sont publiés en français ; les champs de contenu arabe restent vides tant qu’une traduction relue n’a pas été fournie. L’interface affiche le français en repli pour les champs arabes absents.

À appliquer après les migrations précédentes de `main`, une seule fois, dans le projet Supabase ciblé. Après exécution, vérifier la présence des deux tables, des politiques RLS et du contenu initial. La migration ne déploie pas l’interface Next.js et un merge GitHub ne l’exécute pas automatiquement.

