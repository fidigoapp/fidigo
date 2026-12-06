# Fidigo — documentation fonctionnelle du produit

> Document de référence fonctionnelle — décembre 2026. Ce document décrit le produit à partir du dépôt et des migrations disponibles. Il complète le cahier des charges, sans le remplacer.

## 1. Vision produit

Fidigo.app est une plateforme SaaS de fidélité digitale destinée aux commerces tunisiens : cafés, restaurants, salons, boutiques, pâtisseries et autres commerces. Le commerçant gère son programme depuis un espace web. Le client rejoint le programme et consulte sa carte depuis son navigateur, sans application native.

La fidélité repose sur un programme à points ou à tampons. Le modèle commercial repose sur des offres qui déterminent les fonctionnalités auxquelles un commerce a droit.

## 2. Comment lire les statuts

- **Présent dans le code** : une page, un composant, une action ou une fonction existe dans le dépôt.
- **Migration disponible** : le SQL existe dans le dépôt, mais cela ne prouve pas qu'il a été exécuté dans Supabase.
- **À tester** : la présence du code ne prouve pas que le parcours a été validé sur un environnement réel.
- **Non disponible / à développer** : le schéma, l'idée ou la documentation peut exister, mais le parcours utilisateur n'est pas implémenté de bout en bout.

Une Pull Request ouverte n'est pas encore intégrée à main. Les migrations ne sont jamais exécutées automatiquement par GitHub ou Vercel.

## 3. Rôles et espaces

### 3.1 Super Admin Fidigo

L'espace Super Admin est séparé de l'espace commerçant.

Fonctions présentes dans le dépôt :
- connexion dédiée par e-mail et mot de passe ;
- contrôle d'accès à partir de platform_admins ;
- consultation et création de commerces ;
- activation et suspension d'un commerce ;
- ouverture temporaire d'un espace commerçant en mode support, avec durée limitée et journalisation ;
- création, modification, activation, désactivation et suppression d'offres ;
- offres standards et offres personnalisées liées à un commerce ;
- affectation d'une offre avec périodicité mensuelle ou annuelle et date de début dans le flux de la migration 17 ;
- génération automatique de la première facture lors de l'affectation d'une offre et des factures suivantes par tâche planifiée ;
- enregistrement de paiements partiels ou complets en espèces ou par virement ;
- annulation auditée d'un paiement.

### 3.2 Commerçant

Fonctions présentes dans le dépôt :
- espace commerçant protégé par l'appartenance active au commerce ;
- tableau de bord et activité ;
- configuration du programme à points ou à tampons ;
- gestion des clients et des cartes ;
- ajout manuel d'un client et inscription publique par QR selon les droits ;
- scanner de carte QR ;
- attribution sécurisée de points ou de tampons ;
- gestion et utilisation de récompenses ;
- historique des opérations ;
- personnalisation de la marque, de la carte et du formulaire d'inscription ;
- configuration des textes d'installation sur l'écran d'accueil ;
- filtrage des fonctionnalités en fonction des droits de l'offre.

### 3.3 Client final

Fonctions présentes dans le dépôt :
- inscription via le QR du commerce ;
- carte digitale publique avec QR individuel ;
- affichage du solde, de la progression et des récompenses ;
- installation facultative de la page carte comme raccourci / expérience PWA sur les appareils compatibles.

**Important :** l'installation PWA n'est pas une carte Apple Wallet ou Google Wallet. La carte digitale utilise une URL contenant un jeton secret de consultation ; toute personne possédant ce lien peut ouvrir la carte. Ce lien doit être traité comme une information privée.

## 4. Fidélité — règles métier

### Points
Le commerçant scanne le QR du client et saisit le nombre de points à attribuer. Le serveur vérifie la carte, le commerce, le programme et les droits, puis enregistre le mouvement et le nouveau solde dans une opération sécurisée.

### Tampons
Le commerçant scanne le QR du client. Une opération ajoute un tampon. La règle fonctionnelle retenue est un tampon par visite.

### Récompenses
Le commerçant crée et gère des récompenses. Lors d'un échange, le serveur vérifie que la récompense est active, qu'elle appartient au bon programme et que le solde est suffisant. La déduction et l'historique sont atomiques.

### Sécurité des opérations
- Les soldes ne sont pas modifiés directement depuis le navigateur.
- Les RPC vérifient l'utilisateur authentifié et son commerce actif.
- Les opérations critiques verrouillent les lignes concernées et enregistrent l'historique dans la même transaction.
- Les cartes utilisent un jeton QR aléatoire, sans donnée personnelle encodée.

## 4 bis. Marketing et notifications Web Push

Le module marketing permet au commerçant de préparer des campagnes destinées uniquement aux clients ayant accepté les notifications Web Push.

L'écran Campagnes présente un tableau avec recherche, filtre par statut et pagination de 10 lignes, ainsi qu'une fenêtre modale de création. Une campagne contient un titre, un message, un lien HTTPS facultatif, une cible et une date d'envoi facultative.

Les critères de ciblage disponibles dans cette première version sont :
- tous les abonnés Web Push du commerce ;
- un ou plusieurs programmes de fidélité ;
- une sélection de clients individuels ;
- l'absence de transaction de fidélité depuis un nombre de jours ;
- un solde total de points minimum et/ou maximum ;
- un anniversaire aujourd'hui ou dans les 7, 15 ou 30 prochains jours.

Les critères sélectionnés sont combinés en logique ET. Le ciblage courant peut être enregistré sous forme de segment nommé et réutilisé sur une campagne ultérieure. Les segments sont isolés par commerce ; la première version permet leur création et leur réutilisation, mais pas encore leur modification ou leur suppression. Le filtre d'inactivité se base sur la dernière transaction de fidélité enregistrée (ou, en l'absence de transaction, sur la création du profil). Le filtre de points additionne les soldes des cartes actives. Les clients sans date de naissance ne correspondent pas au filtre anniversaire.

Les campagnes programmées nécessitent un ordonnanceur sécurisé qui appelle périodiquement l'Edge Function. La présence du code ne signifie pas que les clés VAPID, la fonction ou le Cron sont déjà configurés sur Supabase.

## 5. Offres et droits fonctionnels

Le catalogue utilise la table subscription_offers. Une offre contient notamment :
- nom et description ;
- type standard ou personnalisé ;
- prix mensuel et annuel ;
- remise mensuelle et annuelle ;
- liste des fonctionnalités ;
- statut actif ou désactivé ;
- commerce cible pour une offre personnalisée.

L'affectation d'un commerce est stockée dans tenant_subscriptions :
- commerce ;
- offre ;
- périodicité monthly ou annual ;
- statut ;
- date d'affectation ;
- date de début starts_on dans le flux de la migration 17.

La fonctionnalité dashboard est le droit minimal obligatoire. Les droits sont calculés côté serveur à partir de l'offre associée au membre authentifié. Le navigateur ne choisit pas son offre et ne peut pas déclarer ses propres droits.

**Synchronisation des droits :** lorsqu'une offre standard est modifiée, les nouvelles fonctionnalités sont appliquées aux contrats de tous les commerces actuellement abonnés à cette offre. Pour une offre personnalisée, seul le commerce ciblé est concerné. Les droits contractuels sont synchronisés sans modifier automatiquement le prix, la remise ou les factures déjà établis. La synchronisation est historisée.

### Fonctionnalités référencées

| Clé | Fonction |
|---|---|
| dashboard | Tableau de bord |
| program | Configuration du programme |
| program_points | Programme à points |
| program_stamps | Programme à tampons |
| customers | Gestion des clients |
| manual_customer_add | Ajout manuel de clients |
| qr_enrollment | Inscription par QR |
| scanner | Scanner QR |
| rewards | Gestion des récompenses |
| history | Historique des opérations |
| branding | Personnalisation de la carte |
| enrollment_customization | Personnalisation de l'inscription |
| pwa_install | Installation sur l'écran d'accueil |

Certaines fonctionnalités ont des dépendances : l'ajout manuel nécessite la gestion des clients ; la personnalisation de l'inscription nécessite la personnalisation de la carte et l'inscription QR ; l'installation nécessite la personnalisation de la carte.

**Quotas commerciaux (migration 21 et 22) :** chaque offre définit `max_programs` et `max_customers`. Une valeur entière positive fixe le plafond ; `NULL` signifie « illimité ». Lors de l'affectation, les valeurs sont copiées dans `tenant_subscriptions.contract_max_programs` et `contract_max_customers` : modifier le catalogue ne change donc pas les contrats existants. Le quota de clients compte les lignes distinctes de `customers` du commerce, tous programmes confondus. Le quota de programmes compte tous les programmes du commerce, y compris les programmes désactivés, afin d'éviter le contournement par désactivation. Des triggers PostgreSQL contrôlent les insertions côté serveur et sérialisent les créations par commerce. Les valeurs sont configurables dans le catalogue Super Admin ; l'affichage de consommation et le parcours de création du commerce avec attribution immédiate de l'offre restent à finaliser.

## 6. Parcours commercial — offre, abonnement, facturation

### 6.1 Attribuer une offre
1. Le Super Admin ouvre le catalogue des offres.
2. Il choisit le commerce et une offre standard active, ou crée une offre personnalisée pour ce commerce.
3. Il choisit la périodicité : mensuelle ou annuelle.
4. Il définit la date de début.
5. Le serveur vérifie les droits Super Admin, l'offre et le commerce, puis enregistre l'affectation.

Une affectation remplace l'offre courante du commerce. Une offre personnalisée est réservée à un seul commerce et est attribuée lors de sa création lorsqu'elle est active.

### 6.2 Génération automatique des factures
L'affectation d'une offre standard ou personnalisée crée automatiquement la première facture pour la période commençant à `starts_on`. La date de fin est calculée selon la périodicité mensuelle ou annuelle. Une tâche quotidienne Supabase `pg_cron` crée ensuite le cycle suivant le lendemain de la fin de la période précédente. La date limite de chaque facture est fixée à 15 jours après la fin de sa période.

Le générateur est idempotent : une même période d'un commerce ne produit pas deux factures actives. Il continue à générer les cycles suivants même si des factures antérieures restent impayées. Les montants et remises sont calculés côté PostgreSQL à partir de l'offre courante et enregistrés en instantané sur chaque facture. Les paiements restent manuels (espèces ou virement) ; aucune suspension automatique n'est déclenchée par un retard.

### 6.3 Enregistrer un paiement
Modes actuellement disponibles :
- espèces ;
- virement bancaire.

Le Super Admin peut enregistrer un paiement partiel ou complet, avec montant, date, référence et note interne. Le reste à payer est calculé à partir des paiements confirmés. Un paiement peut être annulé avec un motif obligatoire et une trace d'audit.

### 6.4 Statuts visibles

Factures :
- pending : en attente ;
- partial : partiellement réglée ;
- paid : réglée ;
- cancelled : annulée ;
- retard : indicateur calculé lorsque la date limite est dépassée et que le solde reste dû.

Abonnement :
- active ;
- suspended.

Ne pas confondre le statut de la facture et le statut d'accès du commerce.

### 6.5 Tableau de recouvrement et alertes
Le tableau Super Admin calcule les montants restant à récupérer et encaissés, les échéances proches et les factures en retard. Une facture est en retard si sa date limite est dépassée et qu'un solde reste dû. Le bloc rouge est masqué lorsqu'aucune facture n'est en retard ; il apparaît uniquement lorsqu'au moins une facture a une échéance dépassée et un solde positif. L'alerte rouge donne accès au détail par facture : commerce, période, montant total, paiements confirmés, solde, échéance et nombre de jours de retard. « Voir le détail » ouvre la fiche du commerce et l'historique des règlements.

Ces alertes sont calculées lorsque la page est chargée ou actualisée. Elles ne constituent pas encore une notification externe automatique.

### 6.6 Limites importantes
- Les factures sont des enregistrements internes de suivi. Elles ne sont pas envoyées automatiquement et ne constituent pas des factures fiscales.
- Aucun paiement en ligne n'est actuellement disponible.
- Aucun prélèvement bancaire ni débit automatique n'est disponible. La génération automatique des factures récurrentes est distincte du paiement automatique.
- Un retard est signalé dans le suivi ; il ne provoque pas automatiquement une suspension.
- Les remboursements, avoirs, reçus fiscaux PDF, notifications et relances automatiques ne sont pas disponibles dans le périmètre actuel.

## 7. Architecture et sécurité

Stack du dépôt :
- Next.js 16.5.0, React 19.3.1 et TypeScript ;
- Tailwind CSS 4 et composants UI ;
- Supabase Auth, PostgreSQL et Row Level Security ;
- Vercel ;
- qrcode et html5-qrcode.

Principes :
- isolation des données par commerce ;
- RLS sur les données privées ;
- vérification des rôles et appartenances côté serveur ;
- opérations sensibles via Server Actions et RPC sécurisées ;
- pas de confiance dans un tenant_id fourni par le navigateur ;
- aucun secret service_role dans le client ou dans une variable NEXT_PUBLIC_* ;
- journalisation des opérations administratives sensibles.

Langues :
- français (fr) ;
- arabe tunisien (ar-TN) avec interface RTL.

## 8. Fonctionnalités non disponibles ou à confirmer

| Fonction | État |
|---|---|
| Paiement en ligne | À intégrer |
| Génération automatique des factures mensuelles/annuelles | Codée dans la migration 18 de la PR19 ; à migrer et tester |
| Prélèvement / débit automatique | Non disponible |
| Facture fiscale / PDF comptable | Non disponible |
| Envoi automatique de factures | Non disponible |
| Relances e-mail/SMS de paiement | Non disponible |
| Fournisseur SMS OTP commerçant | À configurer et tester avant de promettre le SMS |
| Quotas numériques de clients actifs | À implémenter et tester côté serveur |
| Réseaux de fidélité collectifs | Structure de base présente ; parcours opérationnels à développer |
| Apple Wallet / Google Wallet | Hors périmètre |
| Application native Android/iOS | Hors périmètre |
| Intégration caisse / POS | À développer |
| Parrainage et campagnes automatisées | À développer |
| Statistiques marketing avancées | À développer |

## 9. État de livraison et validation

Pour chaque fonctionnalité, suivre séparément :
1. code présent dans Git ;
2. migration SQL présente ;
3. migration exécutée sur l'environnement concerné ;
4. build et lint réussis ;
5. tests fonctionnels et sécurité réussis ;
6. déploiement en production confirmé.

La présence du code ou la fusion d'une PR ne prouve pas les étapes suivantes. Les migrations Supabase doivent être exécutées explicitement et les tests doivent être consignés avec leur environnement et leur date.

## 10. Documents associés

- Cahier des charges initial : document de référence des exigences.
- Guide Super Admin — offres, abonnements et paiements : procédure opératoire.
- Prompt Stitch — refonte UX Super Admin : brief de conception.
- État d'avancement et roadmap.
- Architecture technique.
- Guide des migrations Supabase.
- Guide de la base Supabase.
- Accès Super Admin.


## Fiabilisation commerciale — fondations ajoutées dans la PR #19

La migration `20261205230000_commercial_contracts_and_audit.sql` ajoute un instantané du tarif contractuel sur l'abonnement (nom de l'offre, montant et remise), un historique avant/après des changements d'abonnement et un journal unifié des opérations commerciales et financières. Les paiements manuels utilisent une clé d'idempotence persistée et unique pour neutraliser les répétitions d'une même requête. La création d'une offre personnalisée active et son affectation initiale sont atomiques : les deux réussissent ou les deux sont annulées. Les factures générées utilisent le tarif contractuel de l'abonnement plutôt que le prix courant du catalogue.

Les insertions et mises à jour de factures et de paiements alimentent automatiquement le journal. Le serveur dispose d'une RPC dédiée pour enregistrer les opérations refusées ou les erreurs après le rollback. Un premier panneau de consultation des 100 derniers événements est intégré à l'écran Abonnements et paiements. Les refus des formulaires d'offre, de l'affectation d'abonnement et des paiements sont partiellement instrumentés. L'instrumentation exhaustive de toutes les actions Super Admin et un système d'alerte externe en cas d'absence d'exécution pg_cron reste à réaliser. Les métriques de la dernière exécution sont affichées dans le Super Admin, une alerte signale une absence de run depuis plus de 36 heures et les erreurs sont isolées par commerce. Cette évolution est présente dans la branche PR #19 et n'est pas considérée comme déployée tant que la PR n'est pas intégrée et les migrations appliquées et vérifiées.


### Désactivation d'une offre et contrats existants

La désactivation d'une offre signifie qu'elle n'est plus disponible pour les nouvelles affectations. Elle ne suspend pas les droits ni la facturation des commerces déjà engagés sur cette offre. La modification ou l'arrêt d'un abonnement existant doit passer par une opération explicite, historisée et auditée. Cette règle évite qu'une action sur le catalogue coupe accidentellement le service d'un client existant.


### Configuration initiale du programme par le commerçant

La création du commerce par le Super Admin crée un programme initial avec des valeurs par défaut techniques. Lors de sa première connexion, le commerçant peut configurer le nom du programme, choisir points ou tampons, définir les paramètres et décrire la récompense. Le changement de type est bloqué dès qu'une carte client a été émise afin de préserver les soldes. La gestion complète de plusieurs programmes et l'inscription d'un même client à plusieurs programmes restent une évolution distincte à finaliser ; la présence de plusieurs lignes dans le schéma ne signifie pas que tous les parcours UI multi-programmes sont déjà disponibles.


Le tableau de bord commerçant affiche la consommation actuelle de l'offre : nombre de programmes et nombre de clients inscrits, comparés à leurs plafonds contractuels. Une limite `NULL` est présentée comme illimitée. La lecture des plafonds passe par une RPC dédiée qui ne révèle pas les autres données de facturation.


### Gestion des programmes de fidélité côté commerçant

La page « Mes programmes de fidélité » affiche les programmes du commerce sous forme de cartes. Chaque carte indique le nom, le type (points ou tampons), les règles principales, la récompense et le statut. Le commerçant peut ouvrir le détail d'un programme, puis ouvrir une modale de modification. La création est proposée uniquement lorsque le quota contractuel n'est pas atteint. Les programmes peuvent être activés ou désactivés ; ils restent comptabilisés dans le quota même lorsqu'ils sont désactivés.

La création, la modification et le changement de statut passent par des RPC PostgreSQL qui déterminent le commerce depuis l'adhésion active du propriétaire ou du gestionnaire. Les quotas restent appliqués par le trigger d'insertion existant. Le type points/tampons ne peut pas être modifié si des cartes ou des récompenses sont déjà rattachées au programme. Les programmes et leurs soldes sont indépendants.

Pour un programme à tampons, l'interface explique la règle : un tampon est ajouté par visite et le commerçant définit le nombre de tampons à collecter pour obtenir la récompense (ex. : 10 tampons = une boisson offerte). Pour un programme à points, le commerçant définit le nombre de points attribués par dinar dépensé.

La gestion des programmes est complétée par l'inscription multi-programmes décrite ci-dessous. Le statut « présent dans le code » ne signifie pas que la migration 27 a été exécutée ni que le parcours a été testé en environnement réel.


## 11. Cycle de vie robuste des programmes

La spécification détaillée est définie dans [Cycle de vie des programmes](loyalty-program-lifecycle.md). Le modèle cible distingue une famille commerciale de ses versions de règles. Une carte reste attachée à la version qu'elle a rejointe ; les soldes ne sont jamais transférés automatiquement. Une version en transition cesse d'accepter de nouveaux clients mais autorise ses clients existants à gagner et utiliser leurs avantages jusqu'à la date de fin annoncée (30 jours par défaut, durée configurable de 1 à 90 jours). À la date de fin, la version est clôturée et passe en lecture seule ; les soldes et historiques sont conservés.

Les modifications de présentation peuvent rester libres. Toute modification du mode points/tampons, du taux de points, de l'objectif de tampons ou des coûts de récompenses doit créer une nouvelle version dès lors que la version possède des cartes ou de l'activité. Le quota commercial doit compter les familles de programmes, pas chaque version historique. Les premières fondations de base de données, les RPC de création de version/transition/clôture, la sélection de la version courante pour les inscriptions et l'interface commerçant de versionnement sont présentes dans les migrations 25-26 et la branche de développement. La migration 27 et les parcours associés ajoutent l'adhésion à plusieurs programmes, le QR unique par client et le sélecteur de programme dans le scanner. Ces changements restent à migrer et à tester ; ils ne sont pas déclarés déployés en production.


### 12. Adhésion d'un client à plusieurs programmes

Un profil client unique est créé par commerce, identifié par son numéro de téléphone. Lors de l'inscription publique via le QR du commerce ou de l'ajout manuel par le commerçant, la liste des programmes actifs qui acceptent de nouveaux membres est présentée. Le client ou le commerçant sélectionne un ou plusieurs programmes. Un programme en pause, en transition, clôturé ou archivé n'est jamais proposé pour une nouvelle adhésion.

Chaque adhésion crée une carte indépendante liée à une version précise du programme. Chaque carte conserve son propre solde, ses récompenses et son historique. Aucune conversion ou fusion de soldes n'est réalisée entre programmes.

Le client possède un QR unique et un lien privé unique par commerce. Le scan retrouve son profil et toutes ses cartes. Le commerçant choisit la carte à créditer avant l'opération. Si un achat doit être crédité sur deux programmes, deux opérations séparées sont réalisées.

Les anciennes cartes conservent leurs jetons historiques pour assurer la compatibilité des QR et liens déjà distribués. La nouvelle identité partagée est utilisée pour les nouvelles cartes et pour la page client multi-programmes.


## Web Push et campagnes marketing

Le module marketing permet à un commerce d'envoyer des notifications Web Push aux clients qui ont explicitement accepté les notifications depuis leur navigateur. L'abonnement est associé au profil client du commerce, pas à une carte individuelle, et peut être révoqué à tout moment.

Une campagne contient un titre, un message court, une URL HTTPS facultative, un filtre d'audience et éventuellement une date de programmation. Les campagnes ont un statut (brouillon, programmée, en cours, envoyée, partiellement envoyée, échouée ou annulée) et des compteurs de destinataires, succès et échecs. Les abonnements et campagnes sont isolés par commerce. Les campagnes ne doivent jamais être envoyées à un client qui n'a pas donné son consentement ou qui s'est désabonné.

Le droit commercial `marketing_campaigns` contrôle l'accès au module. Dans la branche de développement, la migration 28, le consentement/révocation sur la carte client, le Service Worker, l'écran commerçant, le ciblage par programme et l'Edge Function de distribution sont présents. La configuration des clés VAPID, le déploiement de la fonction, l'ordonnanceur des campagnes programmées et les tests sur appareils réels restent nécessaires avant activation en production.

### Accès rapide au scanner client

Lorsque le droit commercial `scanner` est actif, un raccourci « Scanner » apparaît dans la barre supérieure de l'espace commerçant. Il ouvre une fenêtre modale sans navigation, qui monte directement le lecteur QR et demande l'accès à la caméra arrière. Le composant de scan existant est réutilisé : après lecture, il retrouve le profil client, permet de choisir le programme/carte, puis d'ajouter des points ou un tampon selon les règles du programme. La fermeture de la fenêtre démonte le lecteur afin d'arrêter la caméra. Une saisie manuelle reste disponible en secours dans la fenêtre.

### Accès rapide au QR code d'inscription

Le top bar de l'espace commerçant affiche un raccourci « QR inscription » uniquement lorsque toutes les conditions de disponibilité sont réunies : droit `qr_enrollment` accordé par l'offre Super Admin, inscription publique activée par le commerçant, commerce actif et au moins un programme actif qui accepte les nouveaux membres avec son droit de programme correspondant. Le raccourci ouvre directement une fenêtre modale dans la top bar avec le QR code d’inscription en grand, le nom du commerce, le lien public, une action de copie du lien et une action d’impression. Il ne redirige pas vers une autre rubrique. Si une condition cesse d'être remplie, le raccourci n'est plus affiché.


## Centre d’aide commerçant

Le dépôt contient une interface de Centre d’aide réservée aux utilisateurs authentifiés de l’espace commerçant, avec une page de recherche, un filtre par catégorie, une page par article et une FAQ intégrée au catalogue. Le menu commerçant ouvre `/[locale]/help`.

Le Super Admin dispose d’une interface `/[locale]/super-admin/help-center` pour créer, modifier, classer, publier, dépublier et supprimer les articles et catégories. Les brouillons ne sont pas visibles des commerçants. Les opérations d’écriture sont réservées aux comptes actifs de `platform_admins` et contrôlées par RLS.

La migration `20261207090000_help_center.sql` crée les tables `help_categories` et `help_articles` et insère le corpus initial : 20 guides et 7 FAQ. Les textes français sont renseignés. Les champs arabes des articles restent vides au départ ; l’interface affiche alors le français comme solution de repli. Les catégories disposent de libellés arabes. La traduction complète et la relecture en arabe tunisien restent à réaliser avant de considérer le Centre d’aide comme entièrement bilingue.

La présence du code et de la migration ne prouve pas que le SQL a été appliqué ni que l’interface a été testée sur un environnement réel. Consulter `docs/help-center-guide.md` pour les procédures et les limites.


## Réorganisation du suivi des abonnements et paiements Super Admin

La page « Abonnements et paiements » place désormais le titre, le raccourci de gestion des offres, les quatre indicateurs (commerces, abonnements actifs, factures à régler et factures en retard), puis le tableau des commerces avec recherche, filtres et action « Gérer » en priorité. Les métriques financières secondaires et le bloc d’alertes empilées ne précèdent plus ce tableau.

La surveillance de la facturation automatique est condensée dans un bandeau horizontal indiquant le dernier état d’exécution, les commerces vérifiés, les factures créées, les commerces en erreur et l’horodatage. Le compteur d’incidents du journal est calculé à partir des événements ko et system_error chargés dans la vue (100 événements maximum).

Deux onglets séparent « Commerces & factures » (par défaut) et « Journal des opérations ». Le journal présente les événements dans un tableau à cinq colonnes (statut, opération, commerce, horodatage, détails) et propose les filtres Tout, Erreurs KO et Succès OK. Les identifiants techniques restent consultables sous forme compacte. Les règles de facturation, les données des factures et les actions d’enregistrement/annulation des paiements ne changent pas.
