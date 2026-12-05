# Stitch brief — refonte UX du Super Admin Fidigo

Copier-coller ce brief dans Stitch. Concevoir une interface haute fidélité ; ne pas inventer de fonctionnalités backend.

## Rôle

Tu es un Lead Product Designer spécialisé dans les SaaS B2B, les outils de gestion d'abonnements et les back-offices financiers. Tu conçois une interface de production pour Fidigo, une plateforme SaaS tunisienne de fidélité digitale pour cafés, restaurants, salons, boutiques et pâtisseries.

L'objectif est de rendre la gestion commerciale compréhensible en quelques secondes pour un opérateur non technique. L'interface actuelle est trop fragmentée : le catalogue des offres, l'affectation, les factures et les paiements obligent l'administrateur à faire des allers-retours et à comprendre trop de formulaires en même temps.

## Décision UX centrale

Penser d'abord en **commerces**, pas en factures isolées.

L'administrateur doit pouvoir répondre immédiatement à ces questions :
1. Quel est le commerce ?
2. Quelle offre lui est attribuée ?
3. Depuis quand cette offre est-elle active ?
4. Est-il actif ou suspendu ?
5. Combien doit-il payer ?
6. Combien a-t-il déjà payé ?
7. Quel est le solde restant et quelle est la prochaine action ?

Créer deux espaces complémentaires, reliés par des actions cohérentes :
- **Abonnements & paiements** : centre opérationnel quotidien, organisé par commerce.
- **Offres** : catalogue et configuration commerciale, avec une affectation déclenchée par une action unique.

Ne pas créer un wizard complexe pour les opérations courantes. Les actions doivent être évidentes, avec des formulaires courts et des valeurs proposées intelligemment.

## Contexte métier réel

### Offres
Une offre peut être standard (réutilisable pour plusieurs commerces) ou personnalisée (liée à un seul commerce, non destinée au catalogue public).

Une offre comporte :
- nom et description ;
- fonctionnalités incluses ;
- prix mensuel en TND ;
- prix annuel en TND ;
- remise mensuelle (%) ;
- remise annuelle (%) ;
- statut actif/désactivé.

La fonctionnalité Tableau de bord est obligatoire. Les fonctionnalités disponibles dans le catalogue sont :
- Tableau de bord ;
- Configuration du programme ;
- Programme à points ;
- Programme à tampons ;
- Gestion des clients ;
- Ajout manuel de clients ;
- Inscription par QR ;
- Scanner QR ;
- Gestion des récompenses ;
- Historique des opérations ;
- Personnalisation de la carte ;
- Personnalisation de l'inscription ;
- Installation sur l'écran d'accueil.

Dépendances : ajout manuel → gestion des clients ; personnalisation de l'inscription → personnalisation de la carte + inscription QR ; installation écran d'accueil → personnalisation de la carte.

### Affectation d'une offre
Pour attribuer une offre standard, l'administrateur choisit le commerce, une offre standard active, la périodicité mensuelle ou annuelle et la date de début.

Une offre personnalisée est créée pour un commerce et peut lui être attribuée automatiquement à la création si elle est active. Une nouvelle affectation remplace l'offre courante du commerce.

### Factures et paiements
Une facture est un enregistrement interne de suivi, créé pour un commerce disposant d'une offre active. Elle contient l'offre, la périodicité, le début et la fin de la période couverte, la date limite de paiement, le sous-total, la remise et le total.

Le montant est calculé côté serveur à partir de l'offre. Le Super Admin enregistre les paiements réellement reçus :
- espèces ;
- virement bancaire.

Les paiements partiels sont autorisés. Le système calcule le total payé et le reste dû. Un paiement confirmé peut être annulé uniquement avec un motif, avec journalisation.

Statuts facture : en attente, partielle, payée, annulée ; l'état en retard est calculé lorsque la date limite est dépassée et qu'un solde reste dû.
Statuts abonnement disponibles dans le modèle actuel : actif, suspendu.

### Limites à respecter dans la maquette
Ne pas représenter comme disponibles :
- paiement en ligne / carte bancaire ;
- prélèvement ou renouvellement automatique ;
- factures fiscales PDF ;
- envoi automatique de factures ;
- rappels SMS/e-mail ;
- remboursements automatisés ;
- rapprochement bancaire ;
- suspension automatique pour impayé ;
- quotas clients actifs effectivement contrôlés, tant que leur moteur n'est pas développé.

Les factures sont internes, pas des factures fiscales. Ne pas utiliser les logos Stripe, PayPal ou d'une banque. Ne pas inventer des indicateurs de revenus récurrents garantis.

## Écran 1 — Abonnements & paiements

Concevoir un écran desktop 1440 px :
- sidebar fixe sobre : Vue d'ensemble, Commerces, Offres, Abonnements & paiements, Activité ;
- header avec titre et compte Super Admin ;
- titre « Abonnements & paiements » et sous-titre explicatif ;
- quatre indicateurs compacts : nombre de commerces, abonnements actifs, factures à régler, factures en retard ;
- recherche par nom de commerce ;
- filtres combinables : offre, statut d'abonnement, situation de paiement (tous, sans offre, actif, suspendu, à régler, en retard).

### Disposition principale
Créer une disposition maître/détail :
- colonne gauche (environ 360 px) : liste compacte des commerces filtrés ;
- panneau droit : fiche du commerce sélectionné.

Chaque ligne commerce montre le nom, l'offre, le badge de statut et éventuellement un indicateur discret de facture à régler. Ne pas afficher les formulaires de facture dans chaque ligne. Ne pas afficher tous les historiques simultanément.

### Fiche commerce
En-tête avec nom, statut, offre, périodicité et date de début.
Actions principales :
- « Attribuer une offre » si aucune offre ;
- « Créer une facture » si abonnement actif ;
- accès au catalogue des offres.

Section factures : période couverte, date limite, montant total, montant payé, reste à payer et statut. L'historique des paiements doit être repliable par facture. Une facture avec solde positif affiche « Enregistrer un paiement ». Une facture payée n'affiche pas cette action.

### Formulaire de création de facture
Ouvrir un panneau ou une modale courte après clic :
- début de période ;
- fin de période ;
- date limite de paiement ;
- aperçu clair du prix, de la remise et du total lorsque ces données sont disponibles.
Les dates peuvent être proposées automatiquement à partir de la date de début et de la dernière facture, mais restent visibles et modifiables. Expliquer clairement que la date limite n'est pas la fin de la période.

### Enregistrer un paiement
Ouvrir un panneau compact lié à la facture :
- montant reçu, prérempli avec le reste dû et modifiable pour un paiement partiel ;
- mode : espèces / virement bancaire ;
- date de réception ;
- référence / numéro de reçu facultatif ;
- note interne facultative.
Afficher le reste dû avant et après saisie. Prévoir confirmation avant validation.

Annulation d'un paiement : action secondaire, confirmation avec champ motif obligatoire. Ne jamais utiliser un simple bouton rouge sans explication.

## Écran 2 — Catalogue des offres

Concevoir une page de catalogue claire, en table ou liste de cartes compactes :
- nom et type (standard/personnalisée) ;
- statut ;
- prix mensuel ;
- prix annuel ;
- nombre de commerces associés ;
- résumé des fonctionnalités ;
- actions modifier / activer-désactiver / supprimer.

Ajouter une recherche et des filtres par type et statut. Les commerces associés doivent être affichés à la demande : nom, périodicité, date de début et statut.

Actions en haut : « Créer une offre » et « Attribuer une offre ».

### Modale Attribuer une offre
Formulaire court dans cet ordre :
1. Commerce (recherche / sélection).
2. Offre standard active.
3. Périodicité (mensuelle / annuelle).
4. Date de début.

Afficher un résumé avant confirmation : commerce, offre, prix correspondant à la périodicité et date de début. Prévenir clairement que l'offre actuelle sera remplacée.

### Modale Créer / modifier une offre
Regrouper les champs en sections :
1. Informations : type, nom, description, commerce cible si personnalisée.
2. Tarifs : mensuel, annuel, remises, prix remisés calculés en direct.
3. Fonctionnalités : groupes lisibles, descriptions courtes et dépendances visibles.
4. Publication : active/désactivée.

Pour une offre personnalisée, afficher les champs périodicité et date de début pour l'affectation automatique si elle est active.

## Direction visuelle

- SaaS B2B premium, calme, fiable et professionnel.
- Fond général gris très clair ; surfaces blanches ; texte bleu nuit / gris foncé ; bleu Fidigo pour l'action primaire.
- Couleurs de statut discrètes : vert actif/payé, ambre partiel/à traiter, rouge retard/erreur, gris suspendu/inactif.
- Typographie très lisible, hiérarchie claire, espaces généreux mais pas excessifs.
- Tableaux et listes denses mais respirants ; chiffres alignés et tabulaires.
- Pas de grandes cartes décoratives, pas de gradients inutiles, pas de dashboards surchargés.
- Libellés métier simples : « Date de début », « Période facturée », « Date limite de paiement », « Reste à payer ».
- Éviter le jargon « échéance » sans explication.

## Responsive et accessibilité

Créer aussi les variantes tablette et mobile. Sur mobile, la liste des commerces devient un écran de sélection puis la fiche s'ouvre en plein écran. Filtres dans un panneau accessible. Formulaires en une colonne. Zones cliquables confortables, labels persistants, focus visible, contrastes suffisants, états vides utiles, erreurs explicites, chargement, succès et confirmation.

## Localisation

Prévoir français et arabe tunisien. L'arabe doit être réellement RTL : navigation, alignements, formulaires, tableaux et panneaux inversés. Les icônes non directionnelles restent inchangées. Dates et montants localisés ; numéros, références et identifiants en LTR.

## Données de démonstration (fictives)

Utiliser uniquement des données clairement fictives :
- Café Jasmin — Offre Starter — Mensuel — début 01/12/2026 — facture 60 TND — payé 30 TND — reste 30 TND — statut partiel.
- Studio Lina — Offre Pro — Annuel — début 15/11/2026 — facture 590 TND — payé 590 TND — reste 0 TND — statut payé.
- Boulangerie Atlas — aucune offre — statut à traiter.

Ces données servent à montrer les états visuels, pas à affirmer des tarifs commerciaux validés.

## Livrables attendus

1. Écran desktop Abonnements & paiements.
2. Écran desktop Catalogue des offres.
3. Modale d'affectation d'une offre.
4. Modale de création/modification d'offre.
5. État détaillé d'un commerce avec factures et paiements.
6. Variantes mobile et RTL arabe.
7. États vides, chargement, erreur, paiement partiel, payé, en retard et sans offre.

Priorité absolue : réduire les décisions simultanées, rendre le prochain geste évident et permettre à un opérateur de gérer un commerce sans devoir comprendre toute la structure de facturation.
