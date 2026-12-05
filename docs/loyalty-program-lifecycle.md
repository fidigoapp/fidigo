# Fidigo — cycle de vie des programmes de fidélité

> Spécification fonctionnelle et technique de référence — décembre 2026. Cette spécification complète le MVP sans remplacer le cahier des charges v2.0.

## 1. Objectif

Permettre au commerçant de faire évoluer ou d'arrêter sa fidélité sans effacer les soldes, récompenses acquises ou historiques des clients. Les décisions importantes doivent être explicites, prévisualisées et historisées.

Principe directeur : le commerçant pilote ses programmes ; les règles promises à un client restent attachées à la version à laquelle sa carte appartient ; Fidigo conserve une trace vérifiable de chaque changement.

## 2. Modèle métier

### 2.1 Programme et version
- Un programme est une famille commerciale (ex. « Carte Baguette »).
- Une version est un jeu immuable de règles de fidélité de cette famille.
- Une famille peut avoir plusieurs versions successives, mais une seule version accepte de nouvelles adhésions à la fois.
- Une carte client reste rattachée à la version qu'elle a rejointe. Elle n'est jamais déplacée automatiquement.
- Les points, tampons, récompenses, transactions et règles d'une version ne sont jamais fusionnés avec ceux d'une autre.
- Une nouvelle famille est utilisée pour une mécanique ou une clientèle réellement distincte ; une nouvelle version sert à faire évoluer les règles du même programme.
- Le quota commercial compte les familles de programmes, pas les versions historiques. Le plafond de familles est contrôlé côté PostgreSQL.

### 2.2 Règles figées dans une version
Les paramètres suivants définissent les règles d'une version :
- mode points ou tampons ;
- nombre de points attribués par dinar, le cas échéant ;
- nombre de tampons requis, le cas échéant ;
- règles de récompense et coûts des récompenses ;
- date d'entrée en vigueur.

Une fois qu'une version a des cartes, opérations ou récompenses, ces règles ne sont pas modifiées sur place. Pour les faire évoluer, le commerçant crée une nouvelle version.

Les informations de présentation non contractuelles (description marketing, couleurs et logo) peuvent être modifiées sans changer les règles. Le nom affiché peut être modifié, mais le nom historique de version doit rester disponible dans les événements et les cartes.

## 3. États et transitions

| État | Nouvelles adhésions | Gagner points/tampons | Utiliser récompenses | Consultation |
|---|---|---|---|---|
| Brouillon | Non | Non | Non | Commerçant |
| Actif | Oui | Oui | Oui | Oui |
| En transition | Non | Oui pour les cartes déjà rattachées, jusqu'à la date de fin | Oui jusqu'à la date de fin | Oui |
| Clôturé | Non | Non | Non | Oui, historique uniquement |
| Archivé | Non | Non | Non | Oui, lecture seule |

Un programme en transition n'est plus proposé aux nouveaux clients. Ses clients existants peuvent terminer leur carte et utiliser leurs récompenses pendant la période annoncée.

La durée par défaut est de 30 jours calendaires. Le commerçant peut choisir une durée entre 1 et 90 jours et voit la date exacte avant confirmation. La clôture est effective à la date et heure enregistrées, fuseau Africa/Tunis. La tâche planifiée de clôture est idempotente ; les RPC métier vérifient également la date limite pour qu'un retard du job ne permette pas de créditer une carte expirée.

Après clôture, les soldes et historiques restent consultables, mais aucune opération de gain ou de rédemption n'est permise. Les récompenses non réclamées expirent à la fin de la transition, conformément à l'information affichée avant confirmation.

## 4. Modification des règles et création d'une version

Le commerçant dispose de trois actions distinctes :
1. Modifier la présentation : change les informations non contractuelles sans toucher aux règles.
2. Créer une nouvelle version : saisit les nouvelles règles et une date d'entrée en vigueur immédiate. L'ancienne version passe en transition ; la nouvelle devient la seule version proposée aux nouveaux clients.
3. Arrêter le programme : l'ancienne version passe en transition, sans nouvelle version.

Avant création d'une version, Fidigo affiche le nombre de cartes/clients concernés, les soldes et récompenses actuellement éligibles, la date de fin, les règles avant/après et un avertissement qu'aucune migration automatique de solde ou de carte n'aura lieu.

Les clients déjà inscrits restent sur l'ancienne version pendant la transition. Les nouveaux clients rejoignent la nouvelle version. À la fin de la transition, l'ancienne version est clôturée. Les clients peuvent ensuite rejoindre la nouvelle version explicitement si le parcours d'adhésion est disponible ; aucun déplacement silencieux n'est fait.

## 5. Récompenses
- Une récompense obtenue selon les règles de la version reste disponible pendant la transition.
- Modifier le coût, le seuil ou la nature d'une récompense crée une nouvelle définition pour la nouvelle version ; cela ne change jamais rétroactivement une récompense ancienne.
- Désactiver une récompense empêche les nouvelles acquisitions, mais ne supprime pas les historiques.
- Une récompense déjà échangée reste visible dans l'historique.
- Les récompenses et leur coût sont liés à une version précise.
- La suppression physique d'une récompense ayant une transaction est interdite ; elle doit être désactivée.

## 6. Clients, cartes et opérations
- Une carte appartient à un client, un commerce et une version de programme.
- Les cartes et soldes de versions différentes sont indépendants.
- Une opération doit vérifier côté serveur le statut et la date limite de la version liée à la carte.
- Une correction crée un mouvement compensatoire avec motif ; aucune transaction historique n'est supprimée ou réécrite.
- Les opérations de crédit et de rédemption restent atomiques et tenant-scoped.
- Une carte bloquée ne peut pas être créditée ou utilisée.
- Le QR actuel est lié à une carte/version. Un QR unique par client et commerce est une évolution séparée qui nécessitera un modèle de résolution multi-cartes et un écran de sélection de programme ; ne pas le simuler avec le QR actuel.

## 7. Inscription et choix de programme
- Les nouveaux clients voient uniquement les versions actives qui acceptent les adhésions.
- Un client ne doit jamais être inscrit automatiquement à une version en transition ou clôturée.
- Si plusieurs programmes indépendants sont actifs, l'inscription doit permettre de choisir explicitement un ou plusieurs programmes, sous réserve que le parcours multi-programmes soit disponible.
- Le parcours existant qui sélectionne le premier programme actif n'est pas suffisant pour annoncer l'inscription multi-programmes complète.

## 8. Quotas et offres Fidigo
- max_programs représente le nombre maximal de familles de programmes créées par commerce.
- Les versions d'une famille ne consomment pas de quota supplémentaire.
- Une famille arrêtée ou archivée continue à compter dans le quota afin d'éviter le contournement par suppression/récréation.
- NULL signifie illimité.
- Une création de famille ou de version est contrôlée côté serveur et respecte les droits de l'offre.
- Les changements d'offre ne suppriment jamais de programme, carte ou historique.

## 9. Interface commerçant
La page de gestion présente les familles et leur version courante, les versions précédentes et leurs états, le nombre de clients/cartes concernés, les soldes et récompenses à honorer, la date de fin de transition et les actions disponibles selon le statut : modifier la présentation, créer une version, arrêter, consulter l'historique. La suppression physique n'est pas proposée.

L'action « Arrêter le programme » demande une confirmation explicite et rappelle la période de transition de 30 jours avant de lancer la clôture.

## 10. Interface client
La carte digitale affiche le programme et la version, la règle de gain applicable, le solde et la progression, les récompenses disponibles, le statut du programme et la date de fin si le programme est en transition. Le client est informé d'une nouvelle version ou d'un arrêt avec la date limite et les conséquences exactes. L'interface ne doit jamais afficher une carte comme active si la date de fin est passée.

## 11. Audit et sécurité
Chaque changement conserve l'identifiant du commerce, du programme/famille et de la version, l'utilisateur authentifié, l'action et l'état précédent/nouveau, les anciennes et nouvelles règles, la date d'exécution et d'effet, la durée et la date de fin de transition, ainsi que le motif selon l'action.

Les RPC SECURITY DEFINER déterminent le commerce depuis auth.uid(), vérifient le rôle owner/manager, valident l'offre, verrouillent les lignes et exécutent les changements dans une transaction. Le navigateur ne fournit jamais un tenant_id comme preuve d'accès.

## 12. Critères d'acceptation obligatoires
1. Une nouvelle version ne modifie aucun solde ni aucune carte existante.
2. Les clients existants restent attachés à leur version pendant la transition.
3. Les nouveaux clients ne peuvent rejoindre que la version active.
4. Les opérations sur l'ancienne version sont permises jusqu'à la date de fin et refusées après, même si le job planifié est en retard.
5. Le job de clôture peut être exécuté plusieurs fois sans effet secondaire.
6. Une famille et ses versions ne peuvent pas dépasser le quota par une course concurrente.
7. Une récompense ancienne reste liée à sa version et son historique.
8. Un commerçant ne peut pas agir sur un programme d'un autre commerce en changeant un identifiant.
9. Un changement de mode points/tampons crée une nouvelle version ; il ne convertit jamais les soldes.
10. L'arabe tunisien et le RTL sont pris en charge.
11. Les parcours existants de scan, inscription, récompense et historique sont testés avec plusieurs familles et versions.
12. Une migration présente dans Git n'est jamais présentée comme exécutée dans Supabase sans vérification explicite.

## 13. Déploiement progressif
1. Vérifier et réconcilier le schéma réel Supabase et l'état des migrations 21 à 24.
2. Ajouter le modèle famille/version et les états de cycle de vie.
3. Sécuriser les RPC de création, versionnement, transition, clôture et opérations.
4. Adapter l'inscription, les cartes, le scanner et les récompenses.
5. Adapter les interfaces commerçant et client.
6. Effectuer les tests de non-régression, RLS, concurrence, dates et fuseau horaire.
7. Réaliser un pilote sur des données de test avant production.

Aucune étape SQL ne doit être appliquée en production tant que les migrations précédentes ne sont pas confirmées et qu'une sauvegarde n'est pas disponible.

## 14. Adhésions multiples et identité QR partagée

Un profil client est unique par commerce. Il peut posséder plusieurs cartes, chacune rattachée à une version de programme et conservant son propre solde, ses récompenses et ses transactions. La création manuelle par le commerçant réutilise le profil existant lorsque le numéro de téléphone est déjà connu et ajoute uniquement les adhésions manquantes.

L'inscription publique présente le catalogue des versions actives qui acceptent les nouveaux membres. Le client sélectionne au moins un programme avant de valider son inscription. Les programmes en pause, en transition, clôturés ou archivés sont exclus de ce catalogue. Les droits de l'offre sont vérifiés côté serveur pour l'inscription QR et pour chaque type de programme sélectionné.

Le profil client porte un QR unique et un lien de consultation privé unique par commerce. Les anciens jetons par carte sont conservés pour que les QR et liens déjà distribués continuent à fonctionner. Le scanner retrouve le profil puis affiche les cartes associées ; le commerçant choisit la carte à créditer. Deux programmes crédités lors du même achat correspondent à deux opérations distinctes.

La migration 27 et les adaptations UI correspondantes sont présentes dans la branche de développement. Elles restent à appliquer dans Supabase et à valider avec les scénarios de migration, de compatibilité des anciens jetons, d'inscription multi-sélection, de scan multi-cartes et de séparation des soldes.
