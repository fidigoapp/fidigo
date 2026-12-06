# Fidigo — base de données Supabase et flux métier

Ce document est le guide de référence du dossier `supabase/`. Il décrit le modèle de données, les relations, les flux applicatifs et les contrôles de sécurité. Les diagrammes Mermaid représentent le fonctionnement prévu par les migrations et les fonctions déjà présentes ; les fonctionnalités encore non implémentées sont signalées explicitement.

> **Important :** un commit ou une Pull Request GitHub ne lance jamais une migration dans Supabase. Chaque fichier SQL doit être exécuté explicitement dans le SQL Editor ou par la procédure de déploiement retenue.

## 1. Architecture générale

Fidigo est une plateforme multi-commerces. Dans le code et la base, un commerce est appelé un **tenant**.

Chaque commerce possède ses utilisateurs membres, ses programmes individuels, ses clients, ses cartes, ses récompenses et son historique. Les données collectives Fidigo sont séparées des programmes individuels.

```mermaid
flowchart TB
    AUTH["Supabase Auth<br/>auth.users"]
    PROFILE["profiles"]
    ADMIN["platform_admins<br/>Administration Fidigo"]
    TENANT["tenants<br/>Commerces"]
    MEMBERS["tenant_members<br/>owner / manager / staff"]
    PROGRAM["loyalty_programs<br/>points ou tampons"]
    CUSTOMERS["customers"]
    CARDS["loyalty_cards<br/>QR token + soldes + statut"]
    REWARDS["rewards"]
    TX["loyalty_transactions"]
    NETWORK["loyalty_networks"]
    PARTNERS["network_merchants"]
    NMEMBERS["network_members"]
    WALLETS["network_wallets"]
    NTX["network_transactions"]

    AUTH --> PROFILE
    AUTH --> MEMBERS
    AUTH --> ADMIN
    TENANT --> MEMBERS
    TENANT --> PROGRAM
    TENANT --> CUSTOMERS
    CUSTOMERS --> CARDS
    PROGRAM --> CARDS
    TENANT --> REWARDS
    CARDS --> TX
    REWARDS --> TX
    NETWORK --> PARTNERS
    TENANT --> PARTNERS
    NETWORK --> NMEMBERS
    NMEMBERS --> WALLETS
    WALLETS --> NTX
```

## 2. Tables et responsabilités

### Authentification et commerces

| Table | Responsabilité | Champs / règles importants |
|---|---|---|
| `auth.users` | Comptes gérés par Supabase Auth | UUID utilisateur ; créée et gérée par Supabase |
| `profiles` | Profil applicatif | `id` lié à `auth.users.id`, nom affiché |
| `tenants` | Commerces inscrits | nom, slug, statut `pending` / `active` / `suspended` |
| `tenant_members` | Appartenance utilisateur-commerce | utilisateur, commerce, rôle et statut |
| `platform_admins` | Administrateurs de la plateforme | compte autorisé, actif/inactif |
| `platform_admin_audit_logs` | Journal des actions Super Admin | auteur, action, cible et métadonnées |
| `subscription_offers` | Catalogue des offres standards et personnalisées | prix mensuel/annuel, remises distinctes, fonctionnalités, statut et commerce cible pour une offre personnalisée |
| `help_categories` | Rubriques du Centre d’aide | slug, titres/descriptions FR et ar-TN, ordre, statut actif |
| `help_articles` | Articles et FAQ du Centre d’aide | catégorie, slug, contenu FR/ar-TN, mots-clés, statut brouillon/publié, auteur et dates |

### Fidélité individuelle

| Table | Responsabilité | Champs / règles importants |
|---|---|---|
| `loyalty_programs` | Programmes d'un commerce | type `points` ou `stamps`, paramètres du programme |
| `customers` | Clients d'un commerce | nom, téléphone, email facultatif, date de naissance |
| `loyalty_cards` | Carte d'un client pour un programme | `qr_token` aléatoire, soldes points/tampons, statut |
| `rewards` | Récompenses proposées | programme associé, coût, description, actif/inactif |
| `loyalty_transactions` | Historique des mouvements | carte, type, variation, récompense éventuelle, date |

### Réseau collectif

| Table | Responsabilité |
|---|---|
| `loyalty_networks` | Programme collectif géré au niveau Fidigo |
| `network_merchants` | Commerces partenaires d'un réseau |
| `network_members` | Membres inscrits au réseau |
| `network_member_customers` | Association explicite entre membre collectif et fiche client locale |
| `network_wallets` | Soldes collectifs du membre |
| `network_rewards` | Récompenses communes |
| `network_transactions` | Historique des opérations collectives |

Les tables du réseau collectif constituent la structure de données. Les parcours complets d'inscription, d'invitation, de crédit/débit et d'échange collectif restent à développer côté serveur ; leur présence en base ne signifie pas que ces parcours sont déjà disponibles dans l'application.

## 3. Relations principales

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : profile
    AUTH_USERS ||--o{ TENANT_MEMBERS : membership
    TENANTS ||--o{ TENANT_MEMBERS : has
    TENANTS ||--o{ LOYALTY_PROGRAMS : owns
    TENANTS ||--o{ CUSTOMERS : registers
    CUSTOMERS ||--o{ LOYALTY_CARDS : owns
    LOYALTY_PROGRAMS ||--o{ LOYALTY_CARDS : defines
    LOYALTY_PROGRAMS ||--o{ REWARDS : offers
    LOYALTY_CARDS ||--o{ LOYALTY_TRANSACTIONS : records
    REWARDS o|--o{ LOYALTY_TRANSACTIONS : redeemed_in
    AUTH_USERS ||--o| PLATFORM_ADMINS : admin_account
    LOYALTY_NETWORKS ||--o{ NETWORK_MERCHANTS : includes
    TENANTS ||--o{ NETWORK_MERCHANTS : joins
    LOYALTY_NETWORKS ||--o{ NETWORK_MEMBERS : enrolls
    NETWORK_MEMBERS ||--o{ NETWORK_MEMBER_CUSTOMERS : links
    CUSTOMERS ||--o{ NETWORK_MEMBER_CUSTOMERS : linked_customer
    NETWORK_MEMBERS ||--o| NETWORK_WALLETS : owns
    LOYALTY_NETWORKS ||--o{ NETWORK_REWARDS : defines
    NETWORK_WALLETS ||--o{ NETWORK_TRANSACTIONS : records
```

**Règles de cohérence :**
- Un utilisateur peut être membre de plusieurs commerces si les appartenances correspondantes existent.
- Un commerce peut posséder plusieurs programmes individuels.
- Une carte est rattachée à un client et à un programme du même commerce.
- Une récompense appartient à un programme individuel ; une opération doit vérifier que la carte et la récompense appartiennent au même périmètre autorisé.
- Les cartes et les transactions d'un commerce ne sont pas automatiquement partagées avec un autre commerce ni avec un réseau collectif.
- Le QR contient un jeton aléatoire, pas le nom ou le téléphone du client.

## 4. Flux de création d'un commerce

Le compte Auth du propriétaire doit exister avant la création du commerce. Le flux d'administration Super Admin utilise également un compte Auth déjà créé.

```mermaid
sequenceDiagram
    actor Owner as Propriétaire
    participant Auth as Supabase Auth
    participant App as Application / Server Action
    participant DB as PostgreSQL
    Owner->>Auth: Créer ou utiliser son compte
    Auth-->>Owner: UUID utilisateur
    Owner->>App: Demander la création du commerce
    App->>DB: create_merchant_tenant(...)
    DB->>DB: Vérifier l'utilisateur et créer le tenant
    DB->>DB: Créer tenant_members (owner)
    DB->>DB: Créer loyalty_programs
    DB-->>App: Commerce créé
    App-->>Owner: Accès à l'espace commerçant
```

### Création par Super Admin

```mermaid
sequenceDiagram
    actor Admin as Super Admin
    participant App as Interface d'administration
    participant DB as PostgreSQL
    Admin->>App: Créer une fiche commerçant
    App->>DB: admin_create_merchant(...)
    DB->>DB: Vérifier is_platform_admin()
    DB->>DB: Créer tenant en statut pending
    DB->>DB: Ajouter le propriétaire dans tenant_members
    DB->>DB: Créer le programme de fidélité
    DB->>DB: Écrire le journal d'audit prévu
    DB-->>App: Résultat de création
    App-->>Admin: Afficher le commerce
    Admin->>App: Activer ou suspendre le commerce
    App->>DB: admin_set_merchant_status(...)
    DB->>DB: Vérifier l'administrateur et modifier le statut
```

Le propriétaire doit avoir un UUID Auth valide. La suspension d'un commerce bloque l'accès métier via les vérifications d'appartenance active ; les données sont conservées.

## 5. Flux d'inscription et de création d'une carte client

Le client peut être ajouté manuellement par le commerçant ou être inscrit via le parcours public prévu. La création métier doit passer par la fonction sécurisée prévue, et non par une écriture directe du navigateur.

```mermaid
flowchart TD
    START([Nouveau client]) --> METHOD{Méthode d'ajout}
    METHOD -->|Manuel| MERCHANT["Commerçant saisit les informations"]
    METHOD -->|Inscription autonome| FORM["Client remplit le formulaire"]
    MERCHANT --> SERVER["Action serveur authentifiée"]
    FORM --> SERVER
    SERVER --> CHECK["Vérifier le commerce et les données"]
    CHECK --> RPC["merchant_create_customer(...)"]
    RPC --> CUSTOMER["Créer customers"]
    CUSTOMER --> CARD["Créer loyalty_cards"]
    CARD --> TOKEN["Générer / associer un qr_token aléatoire"]
    TOKEN --> DONE["Carte créée et liée au programme"]
```

La fonction `merchant_create_customer` est une opération sécurisée côté base. Les champs email et date de naissance sont disponibles dans le modèle client ; l'email peut être facultatif selon le formulaire et les règles applicatives en vigueur.

## 6. Flux du scan QR et attribution de points ou tampons

Le scanner lit le jeton QR de la carte. La recherche doit être limitée au commerce actif du commerçant connecté. Le serveur ne doit jamais accepter un `tenant_id` fourni par le navigateur comme preuve d'autorisation.

```mermaid
sequenceDiagram
    actor Merchant as Commerçant
    participant Camera as Scanner QR
    participant Action as Server Action
    participant DB as Supabase / PostgreSQL
    Merchant->>Camera: Démarrer la caméra
    Camera->>Camera: Lire le QR et extraire le token
    Camera->>Action: lookupScannedCardAction(token)
    Action->>DB: merchant_get_card_by_qr(token)
    DB->>DB: Vérifier auth.uid(), commerce actif et membership actif
    DB->>DB: Chercher le token dans le périmètre autorisé
    DB-->>Action: Carte + client + programme + soldes + statut
    Action-->>Camera: Afficher la fiche client
    Merchant->>Camera: Choisir points ou tampon
    Camera->>Action: addPointsAction(...) ou addStampAction(...)
    Action->>DB: RPC sécurisée d'attribution
    DB->>DB: Verrouiller la carte et valider programme/statut
    DB->>DB: Mettre à jour le solde et insérer la transaction
    DB-->>Action: Résultat atomique
    Action-->>Merchant: Confirmer l'opération et actualiser le solde
```

### Détail des contrôles d'attribution

```mermaid
flowchart TD
    A([Demande d'attribution]) --> B["Identifier le commerçant avec auth.uid()"]
    B --> C{"Membre actif<br/>et commerce actif ?"}
    C -->|Non| X([Refuser])
    C -->|Oui| D["Charger et verrouiller la carte"]
    D --> E{"Carte du commerce<br/>et carte active ?"}
    E -->|Non| X
    E -->|Oui| F{"Type de programme"}
    F -->|Points| G["Valider le nombre de points"]
    F -->|Tampons| H["Ajouter un tampon selon la règle"]
    G --> I["Mettre à jour le solde"]
    H --> I
    I --> J["Insérer loyalty_transactions"]
    J --> K([Valider la transaction SQL])
```

Les RPC d'opérations sont conçues pour réaliser la mise à jour du solde et l'écriture de l'historique dans une même transaction SQL. Une erreur doit annuler l'ensemble de l'opération.

## 7. Flux d'utilisation d'une récompense

```mermaid
sequenceDiagram
    actor Merchant as Commerçant
    participant App as Application
    participant DB as PostgreSQL
    Merchant->>App: Sélectionner une carte et une récompense
    App->>DB: merchant_redeem_reward(card_id, reward_id)
    DB->>DB: Vérifier le commerçant et le statut de la carte
    DB->>DB: Vérifier que la récompense est active et liée au bon programme
    DB->>DB: Verrouiller la carte et vérifier le solde
    alt Solde suffisant et récompense valide
        DB->>DB: Déduire le coût de la récompense
        DB->>DB: Insérer la transaction de dépense
        DB-->>App: Échange validé
    else Validation impossible
        DB-->>App: Refus sans modification du solde
    end
    App-->>Merchant: Afficher le résultat
```

La modification d'une récompense passe par `merchant_update_reward`. La suppression via `merchant_delete_reward` est refusée si des transactions y font référence ; dans ce cas, la récompense doit être désactivée plutôt que supprimée afin de préserver l'historique.

## 8. Flux de blocage et déblocage d'une carte

```mermaid
flowchart TD
    A([Commerçant ouvre la fiche client]) --> B["Choisir Bloquer ou Débloquer"]
    B --> C["Action serveur : merchant_set_loyalty_card_status"]
    C --> D["Vérifier l'utilisateur et son commerce actif"]
    D --> E["Vérifier que la carte appartient au commerce"]
    E --> F["Verrouiller la carte et changer son statut"]
    F --> G["Conserver les soldes et l'historique"]
    G --> H([Carte bloquée ou réactivée])
    H --> I["Les opérations de fidélité refusent une carte bloquée"]
```

Le blocage ne supprime pas la carte, ne modifie pas les soldes et ne supprime pas les transactions.

## 9. Isolation multi-commerce et sécurité RLS

```mermaid
flowchart TD
    REQ["Requête d'un utilisateur connecté"] --> UID["Lire auth.uid() côté Supabase"]
    UID --> MEMBER{"Appartenance active<br/>au commerce ?"}
    MEMBER -->|Non| DENY["Refuser l'accès"]
    MEMBER -->|Oui| TENANT{"Commerce actif ?"}
    TENANT -->|Non| DENY
    TENANT -->|Oui| POLICY["Appliquer les politiques RLS"]
    POLICY --> READ["Autoriser uniquement les lignes du périmètre"]
    POLICY --> WRITE["Écriture métier via RPC autorisée"]
    WRITE --> VALIDATE["Revalider carte, programme, récompense et statut"]
    VALIDATE --> COMMIT["Écriture atomique + historique"]
```

Principes obligatoires :
- RLS activée sur les tables exposées.
- L'identité provient de `auth.uid()`, jamais d'un identifiant utilisateur déclaré par le client.
- Le commerce autorisé est déterminé côté serveur à partir des appartenances.
- Ne pas faire confiance à un `tenant_id` envoyé par le navigateur.
- Les soldes ne sont jamais modifiés directement depuis le navigateur.
- Les RPC sensibles vérifient le commerce, le programme, la carte, son statut et la récompense.
- Les fonctions privilégiées doivent avoir des droits d'exécution limités ; aucune clé `service_role` ne doit être exposée au client.
- Les rôles `owner`, `manager` et `staff` existent dans les données, mais des permissions métier détaillées par rôle restent à compléter avant d'ouvrir toutes les fonctions aux employés.

## 10. Migrations SQL et ordre d'application

Les migrations doivent être appliquées dans l'ordre chronologique de leur préfixe :

| Ordre | Fichier | Apport principal |
|---:|---|---|
| 1 | `20261204160000_platform_admins.sql` | Administrateurs de la plateforme, audit et fonction de vérification admin |
| 2 | `20261204170000_fidigo_tenant_core.sql` | Profils, commerces, membres, programmes, clients, cartes, récompenses, transactions, RLS |
| 3 | `20261204180000_collective_loyalty_networks.sql` | Programmes multiples, réseaux collectifs, partenaires, membres, portefeuilles et transactions collectives |
| 4 | `20261204220000_platform_admin_merchant_management.sql` | Lecture Super Admin et création sécurisée de commerçants |
| 5 | `20261204230000_platform_admin_merchant_status.sql` | Activation/suspension des commerces et contrôle d'accès associé |
| 6 | `20261205090000_secure_loyalty_operations.sql` | RPC sécurisées pour créer clients/récompenses, attribuer points/tampons et échanger une récompense |
| 7 | `20261205100000_customer_birthdate_email.sql` | Email et date de naissance client, évolution de la fonction de création |
| 8 | `20261205110000_customer_card_status.sql` | Blocage/déblocage sécurisé d'une carte |
| 9 | `20261205120000_reward_management.sql` | Modification et suppression contrôlée des récompenses |
| 10 | `20261205130000_merchant_qr_card_lookup.sql` | Recherche sécurisée d'une carte à partir de son QR token |
| 11 | `20261205140000_merchant_branding_settings.sql` | Préférences visuelles par commerce et stockage sécurisé des logos |
| 12 | `20261205150000_public_customer_enrollment.sql` | Inscription publique, jeton de carte personnel et lecture publique limitée de la carte |
| 13 | `20261205160000_subscription_offers_admin.sql` | Catalogue Super Admin des offres standards/personnalisées, prix, remises, activation/désactivation, suppression et audit |
| 14 | `20261205170000_super_admin_merchant_workspace.sql` | Accès temporaire et audité du Super Admin à un espace commerçant, sélection/changement de commerce, sortie et expiration après 2 heures |
| 15 | `20261205180000_subscription_payments.sql` | Échéances de facturation, paiements partiels ou complets en espèces/virement, historique et annulation auditée d’un règlement |
| 16 | `20261205190000_fix_admin_workspace_tenant_ambiguity.sql` | Correction des fonctions d’accès temporaire Super Admin |
| 17 | `20261205200000_subscription_start_dates_and_access_gate.sql` | Date de début d’abonnement, périodicité choisie et blocage de l’espace commerçant sans offre active |

### Procédure d'application

1. Vérifier le projet Supabase ciblé (développement ou production).
2. Ouvrir le SQL Editor Supabase.
3. Appliquer les migrations dans l'ordre ci-dessus, sans sauter de dépendance.
4. Vérifier le résultat de chaque script avant de passer au suivant.
5. Tester avec au moins deux commerces et deux comptes différents pour contrôler l'isolation.
6. Ne pas considérer une migration comme exécutée simplement parce qu'elle est présente sur GitHub.

Pour une base existante, vérifier l'historique réel des migrations déjà exécutées avant de rejouer un script. Ne pas exécuter aveuglément une migration déjà appliquée si elle n'est pas idempotente.

## 11. RPC principales

| Fonction | Usage | Contrôles essentiels |
|---|---|---|
| `is_platform_admin()` | Vérifier le statut Super Admin | utilisateur authentifié et admin actif |
| `create_merchant_tenant(...)` | Créer l'espace commerçant | création du commerce, membership owner et programme |
| `admin_create_merchant(...)` | Création par Super Admin | admin actif, création et audit |
| `admin_set_merchant_status(...)` | Activer/suspendre un commerce | admin actif, statut autorisé et audit |
| `is_active_tenant_member(...)` | Vérifier l'accès métier | membership actif et commerce actif |
| `merchant_create_customer(...)` | Ajouter un client et sa carte | utilisateur et commerce autorisés, données validées |
| `merchant_create_reward(...)` | Créer une récompense | programme appartenant au commerce |
| `merchant_add_points(...)` | Ajouter des points | carte active, programme points, validation et transaction |
| `merchant_add_stamp(...)` | Ajouter un tampon | carte active, programme tampons, validation et transaction |
| `merchant_redeem_reward(...)` | Échanger une récompense | carte active, récompense active du bon programme, solde suffisant |
| `merchant_set_loyalty_card_status(...)` | Bloquer/débloquer une carte | carte appartenant au commerce actif |
| `merchant_update_reward(...)` | Modifier une récompense | récompense du commerce et valeurs valides |
| `merchant_delete_reward(...)` | Supprimer une récompense | suppression uniquement si aucune transaction ne la référence |
| `merchant_get_card_by_qr(...)` | Retrouver une carte avec son QR token | utilisateur connecté, commerce actif, membership actif et token correspondant |
| `admin_upsert_subscription_offer(...)` | Créer/modifier une offre standard ou personnalisée | Super Admin actif, prix/remises/fonctionnalités validés, commerce requis pour une offre personnalisée et audit |
| `admin_set_subscription_offer_status(...)` | Activer/désactiver une offre | Super Admin actif et audit |
| `admin_delete_subscription_offer(...)` | Supprimer une offre | Super Admin actif et audit |

Les signatures SQL exactes et les droits `GRANT/REVOKE` font foi dans les fichiers de migration. Ce tableau est un index fonctionnel, pas un remplacement des définitions SQL.

## 12. Vérifications fonctionnelles avant lancement

- [ ] Un propriétaire peut accéder uniquement à son commerce actif.
- [ ] Un utilisateur sans appartenance ne peut pas lire les clients ou cartes du commerce.
- [ ] Un commerce suspendu ne peut plus effectuer d'opérations métier.
- [ ] Un commerçant peut créer un client et une carte.
- [ ] Le QR token permet de retrouver une carte uniquement depuis le commerce autorisé.
- [ ] Un QR token d'un autre commerce ne révèle aucune information client.
- [ ] Un programme points accepte l'ajout de points et refuse l'ajout de tampons.
- [ ] Un programme tampons accepte l'ajout de tampons et refuse l'ajout de points.
- [ ] Une carte bloquée ne peut recevoir ni points ni tampons ni être utilisée pour une récompense.
- [ ] Une récompense inactive ou appartenant à un autre programme est refusée.
- [ ] Un échange impossible ne modifie pas le solde.
- [ ] Chaque opération validée crée une ligne d'historique cohérente.
- [ ] La modification/suppression d'une récompense préserve l'historique existant.
- [ ] Les parcours QR sont testés sur plusieurs navigateurs et appareils mobiles.

## 13. Fonctionnalités reportées ou incomplètes

- Les opérations complètes du réseau collectif (adhésion, invitation, portefeuille, transactions et récompenses) doivent encore être développées côté serveur.
- Les permissions fines par rôle commerçant restent à définir.
- L'audit automatique de toutes les actions Super Admin doit être vérifié et complété.
- Les notifications SMS, Wallet Apple/Google, intégrations de caisse et application mobile native ne font pas partie du MVP actuel.
- L'authentification SMS nécessite un fournisseur SMS Supabase configuré et testé ; ne pas annoncer cette fonctionnalité comme opérationnelle avant validation réelle.

## 14. Documents liés

- [Guide détaillé des migrations](../docs/database-migrations.md) — procédure et explications complémentaires.
- [Dossier des migrations SQL](./migrations/) — définitions exécutables de la structure, des politiques et des fonctions.


## 15. Personnalisation visuelle des commerces

La migration `20261205140000_merchant_branding_settings.sql` ajoute la table `merchant_branding_settings`, isolée par `tenant_id`, pour enregistrer les préférences d'identité visuelle, le rendu de la carte et les champs optionnels du formulaire d'inscription.

Les réglages JSONB sont validés et normalisés côté serveur. Le commerçant connecté est déterminé à partir de `auth.uid()` et de son appartenance active ; le navigateur ne choisit jamais le `tenant_id` à modifier.

Le bucket Storage public `merchant-branding` conserve les logos (PNG, JPG ou WEBP, 2 Mo maximum). Les écritures dans Storage sont limitées par des politiques RLS au dossier UUID du commerce auquel l'utilisateur appartient. Les URL publiques du logo sont enregistrées dans `merchant_branding_settings.logo_url`.

Paramètres actuellement persistés :
- Palette : couleur principale, secondaire, arrière-plan et texte.
- Carte : style classique/dégradé/minimal, motif, arrondis et typographie.
- Contenu : titre et message d'accueil, titre et pied de carte.
- Affichage : logo, QR personnel et progression.
- Formulaire : demande facultative de l'e-mail et de la date de naissance.

L'éditeur, l'aperçu, le formulaire public et la carte client utilisent les mêmes réglages persistés. Le parcours public et la carte réelle sont décrits à la section 16. L'exécution de la migration dans Supabase est obligatoire avant d'enregistrer ces paramètres.


## 16. Inscription publique et carte client personnelle

La migration `20261205150000_public_customer_enrollment.sql` active les fonctions publiques suivantes :

- `public_get_enrollment_config(p_slug)` : retourne uniquement les informations publiques d'un commerce actif ayant explicitement activé l'inscription.
- `public_register_customer(...)` : vérifie les champs et les options du formulaire, puis crée atomiquement le client et sa carte avec deux jetons UUID distincts.
- `public_get_loyalty_card(p_public_token)` : retourne les seules données nécessaires à l'affichage de la carte correspondant au jeton personnel.

Le QR de la carte contient toujours le `qr_token` technique utilisé par le scanner commerçant. Le lien personnel du client utilise `public_token`, aléatoire et distinct, afin de ne pas exposer le jeton de scan dans l'URL de la carte.

**Sécurité et limites à connaître avant lancement :**
- Le lien de carte est un secret de type *bearer link* : toute personne qui le possède peut consulter la carte. Le client doit le conserver et éviter de le partager.
- Le numéro de téléphone n'est pas vérifié par SMS dans cette livraison. Un OTP nécessitera un fournisseur SMS Supabase configuré et testé.
- La protection anti-automatisation / limitation de débit doit être activée au niveau de l'hébergement ou d'un service dédié avant d'ouvrir largement l'inscription publique.
- Les fonctions publiques ne permettent pas de lire les listes clients ni les données personnelles complètes d'un commerce.
- L'inscription est refusée si le commerce est inactif, si le programme n'est pas actif ou si le commerçant n'a pas activé l'inscription publique.

Appliquer les migrations dans l'ordre : branding settings (#11), puis inscription publique (#12). Les fonctions publiques ne sont pas opérationnelles tant que la migration #12 n'a pas été exécutée dans le projet Supabase.

## 17. Offres et droits fonctionnels des commerçants

La migration `20261205160000_subscription_offers_admin.sql` met en place le catalogue des offres et leur attribution aux commerces.

### Modèle de données

- `subscription_offers` : nom, description, liste des fonctionnalités, prix mensuel/annuel, remises, type standard/personnalisé et statut.
- `tenant_subscriptions` : offre actuellement attribuée au commerce, période de facturation, date de début (`starts_on`) et statut d’accès.
- Une offre standard est créée par le Super Admin puis attribuée à un commerce depuis le back-office.
- Une offre personnalisée est liée à un seul commerce et lui est attribuée automatiquement lors de sa création, avec une périodicité et une date de début choisies.
- L’interface Super Admin est organisée autour du catalogue : chaque offre affiche les commerces qui lui sont associés, leur périodicité et leur date de début. Un filtre permet d’isoler une offre.
- Lors d’une affectation, le Super Admin choisit le commerce, l’offre, la périodicité mensuelle/annuelle et la date de début. Le changement d’offre remplace l’affectation précédente du commerce.
- La fonctionnalité `dashboard` est obligatoire dans chaque offre. Sans offre active ayant commencé, l’espace commerçant est redirigé vers une page expliquant que l’activation d’une offre est nécessaire.
- Désactiver une offre la retire des nouvelles affectations, mais ne coupe pas les droits et la facturation des abonnements déjà conclus. Pour arrêter un abonnement existant, le Super Admin doit effectuer une opération explicite de changement/suspension. Une offre affectée ne peut pas être supprimée avant réaffectation.
- La migration 17 retire les affectations à l'offre technique de transition : les commerces déjà présents doivent recevoir une offre commerciale visible avant de retrouver l'accès à leur backoffice.

### Catalogue des fonctionnalités

Les clés autorisées dans `subscription_offers.features` sont :

| Clé | Fonction contrôlée |
|---|---|
| `dashboard` | Tableau de bord |
| `program` | Accès à la rubrique programme |
| `program_points` | Programme à points |
| `program_stamps` | Programme à tampons |
| `customers` | Gestion des clients |
| `manual_customer_add` | Ajout manuel de clients |
| `qr_enrollment` | Inscription publique par QR code |
| `scanner` | Scanner QR et opérations de fidélité |
| `rewards` | Gestion et utilisation des récompenses |
| `history` | Historique des opérations |
| `branding` | Personnalisation visuelle de la carte |
| `enrollment_customization` | Personnalisation du formulaire d'inscription |
| `pwa_install` | Installation de la carte sur l'écran d'accueil |

La personnalisation du formulaire nécessite également `branding` et `qr_enrollment`. L'option d'installation nécessite `branding`. Le formulaire Super Admin ajoute automatiquement ces dépendances et la fonction SQL les vérifie également.

### Contrôle des accès

- `merchant_get_feature_access()` détermine les fonctionnalités à partir de l'utilisateur authentifié, de son appartenance active, du commerce actif et de l'abonnement actif. Aucun `tenant_id` envoyé par le navigateur n'est utilisé.
- `merchant_has_feature(p_feature_key)` vérifie une fonctionnalité pour la session commerçant.
- `tenant_has_feature(p_tenant_id, p_feature_key)` est une fonction interne utilisée par les RPC de confiance et les fonctions publiques.
- Les menus non inclus sont masqués dans l'espace commerçant et les pages correspondantes sont refusées côté serveur.
- Les opérations sensibles (création de clients, scanner, points/tampons, récompenses, blocage de carte et inscription publique) revérifient les droits dans PostgreSQL. Masquer un bouton n'est jamais considéré comme une protection suffisante.
- La carte digitale existante reste consultable par son lien personnel ; les éléments de personnalisation, d'installation et les récompenses sont limités selon les droits de l'offre.

### Attribution et vérifications à réaliser

1. Créer une offre standard en cochant uniquement les fonctionnalités réellement incluses.
2. Attribuer cette offre à un commerce avec la période mensuelle ou annuelle.
3. Vérifier que les menus non inclus disparaissent et que les URL directes sont refusées.
4. Appeler les RPC depuis une session commerçant pour vérifier qu'une fonctionnalité non incluse est refusée même sans passer par l'interface.
5. Modifier les fonctionnalités d'une offre et vérifier que les commerces qui l'utilisent reçoivent les nouveaux droits.
6. Créer une offre personnalisée et vérifier qu'elle est liée uniquement au commerce sélectionné.
7. Désactiver l'offre et vérifier que les opérations sont bloquées sans suppression des clients, cartes ou historiques.
8. Réactiver l'offre et vérifier le rétablissement des droits.

**Périmètre non couvert par cette migration :** les quotas numériques (notamment le nombre maximal de clients actifs), les dérogations individuelles distinctes d'une offre personnalisée, le cycle complet d'essai/paiement/renouvellement et l'historique détaillé des abonnements restent à développer. Les tarifs et quotas du cahier des charges sont des propositions à valider commercialement.


## 17. Accès Super Admin à un espace commerçant

La migration `20261205170000_super_admin_merchant_workspace.sql` permet au Super Admin d'ouvrir temporairement le backoffice d'un commerce actif sans se déconnecter et sans utiliser les identifiants du commerçant.

Le flux est explicite et limité :
- `admin_start_merchant_workspace(p_tenant_id)` vérifie le compte Super Admin et le statut actif du commerce, ferme l'éventuelle session de support précédente, puis ouvre une session pour un seul commerce.
- Une appartenance technique temporaire est ajoutée à `tenant_members` avec le rôle `platform_admin` et le marqueur `is_platform_admin_access = true`. Elle est créée uniquement par la fonction SQL sécurisée ; si une appartenance existait déjà, son rôle et ses valeurs d’origine sont restaurés à la sortie.
- `admin_get_active_merchant_workspace()` retourne le commerce actuellement sélectionné uniquement au Super Admin authentifié.
- `admin_end_merchant_workspace()` ferme la session et supprime l'appartenance temporaire créée pour cette session.
- La session expire automatiquement après deux heures. Les politiques RLS et `is_active_tenant_member(...)` n'acceptent l'appartenance technique que si la session existe, n'a pas expiré et que le compte Super Admin est toujours actif.
- Les ouvertures et fermetures sont inscrites dans `platform_admin_audit_logs`.

Dans l'interface, le Super Admin conserve un bandeau visible, un sélecteur pour changer de commerce et un bouton de retour à l'administration. Les opérations métier effectuées pendant cette session utilisent l'identité Auth du Super Admin et restent donc attribuables à ce compte ; il ne s'agit pas d'une connexion au compte du propriétaire.

**Déploiement :** appliquer la migration 14 après la migration 13. L'accès au backoffice dépend aussi de l'offre active du commerce, qui continue de déterminer les fonctionnalités visibles et autorisées.


## 18. Facturation et suivi des paiements d'abonnement

La migration `20261205180000_subscription_payments.sql` ajoute une première gestion manuelle des règlements depuis le Super Admin.

### Modèle de données

- `subscription_invoices` : échéance d'un commerce, offre et période facturée, date limite, prix catalogue, remise appliquée, montant total en TND et statut.
- `subscription_payments` : règlements associés à une échéance, montant, méthode, référence éventuelle, note interne, date de réception et administrateur ayant enregistré l'opération.
- Une échéance peut recevoir plusieurs règlements : le montant payé est la somme des paiements confirmés et le reste dû est calculé à partir du total.
- Une période identique ne peut pas avoir deux échéances actives pour un même commerce.
- Les paiements annulés restent dans l'historique avec leur statut ; ils ne sont plus comptabilisés dans le total payé.

### Parcours Super Admin

1. Ouvrir **Abonnements et paiements**.
2. Attribuer une offre au commerce avec sa périodicité et sa date de début : la première échéance est créée automatiquement.
3. Les cycles suivants sont générés par la tâche quotidienne Supabase `pg_cron`, le lendemain de la fin de la période précédente ; la date limite est à J+15.
4. Enregistrer un règlement en espèces ou par virement bancaire. Le montant peut être inférieur au solde restant pour permettre un paiement partiel.
5. Consulter l'historique et le solde restant. Un règlement erroné peut être annulé avec un motif obligatoire ; l'écriture originale est conservée.

### RPC et sécurité

| Fonction | Usage | Contrôles essentiels |
|---|---|---|
| `generate_due_subscription_invoices()` | Générer les échéances récurrentes | Exécution réservée au rôle PostgreSQL par le job Cron ; périodes idempotentes, montant calculé côté serveur |
| `admin_record_subscription_payment(...)` | Enregistrer un règlement | Super Admin actif, échéance non annulée, montant positif ne dépassant pas le solde restant, méthode autorisée et audit |
| `admin_void_subscription_payment(...)` | Annuler une écriture de paiement | Super Admin actif, motif obligatoire, recalcul du solde et audit |

Les tables sont lisibles uniquement par les Super Admins via RLS. Les paiements passent par les fonctions SQL sécurisées ; les factures sont créées par l'affectation ou par le job planifié. L'ancienne RPC de création manuelle est révoquée aux rôles client dans la migration 18.

### Limites de cette première version

- Les méthodes prises en charge sont les espèces et le virement bancaire.
- Le paiement en ligne et les webhooks de prestataires ne sont pas intégrés.
- Les échéances sont générées automatiquement après affectation et à chaque cycle. Les paiements restent manuels ; aucun prélèvement bancaire ni débit automatique n'est exécuté.
- Un retard de paiement est signalé dans l'interface, mais ne suspend pas automatiquement le commerce ni ses fonctionnalités.
- La génération d'une échéance ne modifie pas à elle seule le statut d'accès de l'abonnement.
- Les reçus PDF, notifications, remboursements et rapprochements bancaires restent à développer.

Appliquer cette migration après les migrations 13 et 14. Le merge GitHub ne l'exécute pas dans Supabase.


## 19. Correction des fonctions d'accès à l'espace commerçant

La migration `20261205190000_fix_admin_workspace_tenant_ambiguity.sql` remplace les fonctions `admin_start_merchant_workspace(...)` et `admin_end_merchant_workspace()` avec des références de colonnes explicitement qualifiées. Elle corrige l'ambiguïté SQL possible entre la colonne de sortie `tenant_id` et les colonnes des tables `tenant_members`.

Cette migration corrective est nécessaire uniquement pour les projets qui ont déjà appliqué la migration 14 dans sa version initiale. **Ne pas réexécuter la migration 14 déjà appliquée** : appliquer cette migration corrective après la migration 15.


## 20. Génération automatique des factures d'abonnement

La migration `20261205210000_automatic_subscription_invoice_generation.sql` (après la migration 17) automatise le cycle de facturation :

1. L'affectation d'une offre mensuelle ou annuelle et de sa date de début crée immédiatement la première facture dans la même transaction SQL.
2. La période suivante commence le lendemain de la fin de la période précédente.
3. Le job Supabase `pg_cron` `fidigo-generate-subscription-invoices-daily` s'exécute chaque jour à 00:10 UTC et crée les factures des nouveaux cycles échus.
4. La date limite est toujours `period_end + 15 jours`.
5. Les périodes impayées ne bloquent pas les cycles suivants. La génération est idempotente et ne crée pas deux factures actives pour le même commerce et la même période.
6. Un changement d'offre dont la date de début chevauche une période déjà facturée est refusé ; choisir une date d'effet après la dernière période facturée.

Les prix et remises sont lus depuis l'offre active côté PostgreSQL. Chaque facture conserve un instantané du tarif. `generation_source` permet de distinguer la facture créée à l'affectation (`assignment`) des cycles automatiques (`recurring`). Les paiements restent saisis manuellement par le Super Admin ; aucun prélèvement automatique ni suspension pour impayé n'est déclenché.

**Contrôle après migration :** dans Supabase Dashboard → Integrations / Cron (ou la page Cron disponible dans le projet), vérifier le job `fidigo-generate-subscription-invoices-daily`. En SQL Editor, `select public.generate_due_subscription_invoices();` peut être exécuté par un administrateur de base pour tester la génération. Ne pas exécuter de test destructif sur les factures de vrais commerces.


## Téléphone de contact du commerce

La migration `20261205220000_merchant_contact_phone.sql` ajoute `tenants.phone`, reprend le téléphone du compte propriétaire lorsqu'il est disponible et fournit `admin_update_merchant_phone(...)` pour modifier le contact depuis le Super Admin. La modale des échéances en retard permet d'enregistrer le numéro et de lancer l'appel via le lien `tel:`. Appliquer cette migration après les migrations 17 et 18, dans l'ordre chronologique, après intégration de la branche.


## 21. Contrat tarifaire et journal commercial

La migration `20261205230000_commercial_contracts_and_audit.sql` (branche PR #19) fige le tarif et la remise convenus dans `tenant_subscriptions`, conserve l'historique avant/après dans `tenant_subscription_history` et crée `commercial_operation_logs` pour la traçabilité unifiée. Les factures automatiques utilisent désormais le tarif contractuel de l'abonnement.

Les triggers journalisent les insertions/mises à jour de factures et paiements. La RPC `admin_log_commercial_operation(...)` est destinée aux actions serveur pour journaliser les refus et erreurs après rollback. L'écran Super Admin de consultation, l'appel systématique de cette RPC depuis chaque action serveur et le monitoring détaillé des exécutions Cron restent à compléter. Appliquer après les migrations 17, 18 et 19, dans l'ordre, et uniquement après intégration de la PR #19.


**Règle importante — désactivation d'une offre :** la migration 20 distingue désormais la disponibilité d'une offre dans le catalogue et la validité d'un contrat existant. Une offre désactivée ne peut plus être attribuée à un nouveau commerce, mais les commerces déjà abonnés conservent leurs droits et leur facturation contractuelle. La désactivation du catalogue ne constitue donc pas une suspension d'abonnement.

## Centre d’aide

La migration `20261207090000_help_center.sql` crée `help_categories` et `help_articles`.

- Les commerçants authentifiés avec une appartenance active lisent uniquement les articles publiés appartenant à une catégorie active.
- Les comptes Super Admin actifs de `platform_admins` peuvent lire les brouillons et gérer catégories et articles.
- La fonction `is_fidigo_platform_admin()` est utilisée par les politiques RLS ; elle ne confère pas à elle seule un accès aux autres données métier.
- Les articles sont stockés avec des champs français et arabe tunisien séparés. Le corpus initial contient le texte français ; les champs arabes des articles sont à compléter.
- Les écritures passent par les actions serveur de `features/help-center/actions` et restent contrôlées par RLS.

Voir [le guide du Centre d’aide](../docs/help-center-guide.md) pour les parcours d’administration et les tests à effectuer.

