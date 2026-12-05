# Guide Super Admin — offres, abonnements et paiements

## Objectif

Le point de départ est toujours le commerce : on lui attribue une offre, on définit la date de début, puis on suit la facturation et les paiements.

## 1. Préparer les offres

Dans Super Admin → Offres :

1. Créer une offre standard destinée à plusieurs commerces.
2. Renseigner son nom, sa description et les fonctionnalités incluses.
3. Définir son prix mensuel et son prix annuel.
4. Définir, si nécessaire, une remise distincte pour chaque périodicité.
5. Laisser l'offre active si elle doit pouvoir être attribuée.

Le droit Tableau de bord est obligatoire. Les fonctionnalités dépendantes sont accompagnées de leurs prérequis dans le formulaire.

### Offre personnalisée
Une offre personnalisée est liée à un seul commerce. Lors de sa création, le Super Admin choisit le commerce, la périodicité et la date de début. Si l'offre est active, elle est attribuée automatiquement à ce commerce. Elle n'est pas destinée au catalogue public.

## 2. Attribuer une offre standard

Dans le catalogue, utiliser l'action Attribuer une offre :

1. Choisir le commerce.
2. Choisir l'offre standard active.
3. Choisir Mensuel ou Annuel.
4. Choisir la date de début.
5. Confirmer.

L'offre attribuée détermine les droits fonctionnels du commerce. Une nouvelle affectation remplace l'affectation courante. Vérifier le commerce et l'offre avant de confirmer.

La date de début est importante : les droits d'accès ne doivent devenir effectifs qu'à partir de cette date, lorsque la migration qui gère starts_on est installée.

## 3. Comprendre les dates

| Champ | Signification |
|---|---|
| Date de début de l'abonnement | Premier jour à partir duquel l'offre doit donner accès au back-office |
| Début de période facturée | Premier jour couvert par la facture |
| Fin de période facturée | Dernier jour couvert par la facture |
| Date limite de paiement | Dernier jour attendu pour recevoir le règlement |

La date limite de paiement n'est pas la date de fin de la période. Une facture peut être payable avant la fin de la période qu'elle couvre.

## 4. Créer une facture interne

Dans Super Admin → Abonnements et paiements :

1. Rechercher le commerce.
2. Sélectionner sa fiche.
3. Vérifier son offre, sa périodicité et sa date de début.
4. Cliquer sur Créer une facture.
5. Vérifier les dates proposées ; corriger si nécessaire.
6. Confirmer la création.

Le montant est calculé côté serveur à partir du prix de l'offre et de la remise correspondant à la périodicité. La facture conserve un instantané des informations commerciales utilisées pour cette période.

**Attention :** il s'agit d'un enregistrement interne de suivi. Il n'est pas envoyé automatiquement au commerçant et ne remplace pas une facture fiscale.

## 5. Enregistrer un paiement

Sur la facture concernée, cliquer sur Enregistrer un paiement puis renseigner :
- montant reçu ;
- mode : espèces ou virement bancaire ;
- date de réception ;
- référence ou numéro de reçu, si disponible ;
- note interne facultative.

Le paiement peut être partiel. Le solde restant est calculé à partir des paiements confirmés.

### Exemple

Une offre coûte 60 TND par mois.
- Facture créée : 60 TND.
- Premier règlement reçu en espèces : 30 TND.
- Statut : partiel ; reste à payer : 30 TND.
- Deuxième règlement reçu par virement : 30 TND.
- Statut : payé ; reste à payer : 0 TND.

## 6. Annuler un paiement enregistré

L'annulation d'un paiement confirmé exige un motif. Le motif est conservé dans la trace d'audit. L'annulation ne doit pas être utilisée pour corriger silencieusement l'historique : enregistrer ensuite le paiement correct si nécessaire.

## 7. Tableau de suivi et alertes de retard

La page Abonnements et paiements présente un résumé financier : montant restant à récupérer, montants encaissés, échéances à venir sous 7 jours et montant des factures en retard.

Une facture est considérée en retard lorsque sa date limite est dépassée et que son solde restant est supérieur à zéro. Le bloc rouge est masqué lorsqu'aucune facture ne répond à ces deux conditions ; il apparaît dès qu'au moins une facture est réellement en retard. L'alerte rouge détaille, pour chaque facture : commerce, offre, période facturée, montant initial, paiements déjà enregistrés, solde restant, date limite et nombre de jours de retard. Le bouton « Voir le détail » ouvre la fiche du commerce et son historique des factures et règlements.

Le total restant à récupérer additionne les soldes de toutes les factures non annulées. Le total encaissé additionne les paiements confirmés. Un paiement partiel réduit immédiatement le solde restant ; une facture réglée sort des alertes de retard.

**Limite actuelle :** l'indicateur de retard est calculé à l'affichage de la page. Il ne s'agit pas encore d'une notification push, d'un e-mail ou d'un SMS envoyé automatiquement. Le Super Admin doit ouvrir/actualiser le tableau de bord pour consulter les alertes.

## 8. Comprendre les statuts

### Facture
- En attente : aucun paiement confirmé.
- Partiel : une partie du montant a été reçue.
- Payée : le montant total est couvert.
- En retard : la date limite est dépassée et un solde reste dû.
- Annulée : facture annulée.

### Abonnement
- Actif : l'affectation est active, sous réserve de la date de début et du statut du commerce.
- Suspendu : l'affectation ne donne pas les droits actifs attendus.

Un statut de facture en retard n'entraîne pas automatiquement une suspension du commerce dans le fonctionnement actuel. Le Super Admin doit traiter la situation selon la politique commerciale de Fidigo.

## 9. Ce que le système ne fait pas encore

Ne pas annoncer les fonctions suivantes comme disponibles :
- paiement par carte ou passerelle en ligne ;
- renouvellement/prélèvement automatique ;
- génération ou envoi d'une facture fiscale ;
- export comptable automatisé ;
- rapprochement bancaire ;
- relances automatiques ;
- remboursements et avoirs automatisés ;
- suspension automatique en cas d'impayé.

Les paiements pris en charge dans le flux actuel sont les espèces et les virements bancaires, saisis manuellement par un Super Admin.

## 10. Contrôles avant mise en production

- Vérifier que les migrations nécessaires sont exécutées sur le bon projet Supabase.
- Vérifier qu'un commerce sans offre active n'accède pas à son back-office.
- Vérifier qu'une offre future ne donne pas accès avant sa date de début.
- Vérifier les prix mensuels/annuels et les remises.
- Tester un paiement partiel puis le solde.
- Tester l'annulation d'un paiement avec motif.
- Vérifier les journaux d'audit.
- Vérifier qu'un commerçant ne peut jamais consulter ou modifier les données commerciales d'un autre commerce.

## 11. État des migrations

Le flux date de début et le contrôle d'accès associé sont portés par la migration 17 : 20261205200000_subscription_start_dates_and_access_gate.sql.

Dans la branche de développement de la refonte commerciale, cette migration est encore liée à la PR correspondante. Ne l'exécuter qu'après intégration et après vérification de l'ordre des migrations déjà appliquées sur l'environnement Supabase. Ne jamais rejouer une migration déjà exécutée.


## 12. Tester l'affichage des retards

Effectuer ces essais sur un environnement de test et avec un commerce/facture de test, jamais en modifiant les factures réelles d'un client.

1. **Sans retard :** ouvrir Abonnements et paiements avec uniquement des factures dont la date limite est aujourd'hui ou dans le futur, ou déjà intégralement réglées. Le bloc rouge doit être absent.
2. **Créer un retard :** sélectionner un commerce de test, créer une facture de test avec un solde positif et une date limite antérieure à aujourd'hui, puis actualiser la page. Le bloc rouge doit apparaître et afficher la période, le montant, le solde, l'échéance et le nombre de jours de retard.
3. **Paiement partiel :** enregistrer un paiement inférieur au solde. Après actualisation, la facture doit rester dans le bloc rouge, avec le solde réduit.
4. **Paiement complet :** régler le solde restant. Après actualisation, cette facture doit disparaître du bloc rouge. Si aucune autre facture n'est en retard, le bloc entier doit disparaître.
5. **Échéance non dépassée :** une facture impayée dont la date limite est aujourd'hui ou future ne doit pas déclencher le bloc rouge.

La date limite peut être saisie dans le formulaire de création de facture. Pour accélérer le test, choisir une date passée (par exemple hier) sur une facture de test. L'alerte est recalculée au chargement/à l'actualisation de la page.
