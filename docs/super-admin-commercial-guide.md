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
5. Choisir la date de début de l'abonnement (préremplie avec la date du jour en Tunisie, mais modifiable).
6. Confirmer.

La date de début est obligatoire. Lorsqu'une facture a déjà été créée pour une période, la nouvelle date doit être postérieure à la fin de la dernière période facturée afin d'éviter un chevauchement.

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

## 4. Génération automatique des factures

Le Super Admin ne crée plus les factures à la main dans le parcours normal. Lorsqu'une offre est attribuée à un commerce, avec sa périodicité et sa date de début, la première facture est créée automatiquement dans la même transaction que l'affectation.

- **Périodicité mensuelle :** la période couvre un cycle d'un mois calendaire.
- **Périodicité annuelle :** la période couvre un cycle de douze mois calendaires.
- **Factures suivantes :** une tâche planifiée Supabase s'exécute chaque jour et crée la facture du nouveau cycle le lendemain de la fin de la période précédente.
- **Date limite :** elle est fixée à 15 jours après la fin de la période facturée.
- **Impayés :** la génération continue même si une ou plusieurs factures précédentes ne sont pas réglées. Aucun blocage ni suspension automatique n'est déclenché par cette génération.
- **Doublons :** une contrainte unique par commerce et période, combinée à une génération idempotente, empêche de créer deux factures actives pour la même période.

Le nom, les fonctionnalités, le prix contractuel et la remise sont figés au moment de l'affectation de l'offre. Modifier le catalogue ne change pas silencieusement les droits ni le prix des abonnements existants. Les factures futures utilisent cet instantané même si le tarif du catalogue est modifié ensuite. Chaque facture conserve également un instantané de ses propres conditions. L'historique indique si la facture a été créée lors de l'affectation ou par le renouvellement planifié. Pour changer d'offre, la nouvelle date de début ne peut pas chevaucher une période déjà facturée : il faut la fixer après la fin de la dernière période facturée. La facture existante conserve son tarif d'origine.

**Attention :** il s'agit d'enregistrements internes de suivi. Ils ne sont pas envoyés automatiquement au commerçant et ne remplacent pas des factures fiscales. La génération automatique des factures n'est pas un prélèvement automatique : le Super Admin continue d'enregistrer les règlements reçus.

## 5. Enregistrer un paiement

Sur la facture concernée, cliquer sur Enregistrer un paiement puis renseigner :
- montant reçu ;
- mode : espèces ou virement bancaire ;
- date de réception ;
- référence ou numéro de reçu, si disponible ;
- note interne facultative.

Le paiement peut être partiel. Le solde restant est calculé à partir des paiements confirmés.

Depuis l'alerte des factures en retard, le bouton « Voir le détail » sélectionne le commerce concerné, ouvre directement le formulaire de règlement de la facture en retard et amène l'utilisateur au panneau de détail.

Dans l'interface, le formulaire de règlement ouvert se referme lorsque le Super Admin sélectionne un autre commerce. Il faut donc ouvrir la facture concernée depuis la fiche du commerce sélectionné avant d'enregistrer un paiement.

### Exemple

Une offre coûte 60 TND par mois.
- Facture créée : 60 TND.
- Premier règlement reçu en espèces : 30 TND.
- Statut : partiel ; reste à payer : 30 TND.
- Deuxième règlement reçu par virement : 30 TND.
- Statut : payé ; reste à payer : 0 TND.

## 6. Annuler un paiement enregistré

L'annulation d'un paiement confirmé exige un motif. Le motif, l'administrateur et l'heure d'annulation sont conservés dans l'écriture du paiement, le journal commercial et l'historique affiché. L'annulation ne doit pas être utilisée pour corriger silencieusement l'historique : enregistrer ensuite le paiement correct si nécessaire.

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
- Vérifier que l'extension Supabase `pg_cron` est disponible et que le job `fidigo-generate-subscription-invoices-daily` est planifié.
- Attribuer une offre à un commerce de test et vérifier que la première facture apparaît immédiatement, avec une date limite à 15 jours après la fin de période.
- Sur un commerce de test, déplacer temporairement la fin de période d'une facture à hier dans SQL Editor, exécuter `select public.generate_due_subscription_invoices();`, puis vérifier qu'une seule facture du cycle suivant est créée. Ne jamais faire ce test sur une facture réelle.
- Relancer la fonction de génération et vérifier qu'aucun doublon n'est créé.
- Vérifier qu'une facture impayée n'empêche pas la création du cycle suivant.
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
2. **Créer un retard :** attribuer une offre à un commerce de test pour générer sa première facture automatiquement. Dans SQL Editor, définir sa `due_date` à hier sur cette facture de test, puis actualiser la page. Le bloc rouge doit apparaître et afficher la période, le montant, le solde, l'échéance et le nombre de jours de retard.
3. **Paiement partiel :** enregistrer un paiement inférieur au solde. Après actualisation, la facture doit rester dans le bloc rouge, avec le solde réduit.
4. **Paiement complet :** régler le solde restant. Après actualisation, cette facture doit disparaître du bloc rouge. Si aucune autre facture n'est en retard, le bloc entier doit disparaître.
5. **Échéance non dépassée :** une facture impayée dont la date limite est aujourd'hui ou future ne doit pas déclencher le bloc rouge.

Pour accélérer le test, modifier uniquement la date limite de la facture de test dans SQL Editor. Ne jamais modifier une facture réelle. L'alerte est recalculée au chargement/à l'actualisation de la page.


## 13. Migration de facturation automatique

La migration `20261205210000_automatic_subscription_invoice_generation.sql` doit être appliquée après la migration 17 (dates de début et contrôle d'accès). Elle ajoute la source de génération, crée la première facture dans `admin_assign_subscription_offer(...)`, puis installe le job quotidien Supabase `pg_cron`. Le job utilise la date locale `Africa/Tunis`, génère les cycles échus, et peut rattraper plusieurs périodes si le job a été indisponible. Ne pas annoncer le système comme opérationnel tant que la migration est exécutée et que le job est visible dans Supabase Cron.

## 14. Modale de détail d'une échéance en retard

Depuis le bloc « Alertes — factures en retard », l'action « Voir le détail » ouvre une modale sans quitter la page. Elle présente les informations du commerce disponibles dans les données chargées (nom, référence, offre, périodicité, statut et date de début), puis le détail de la facture concernée : période, date limite, montant initial, paiements confirmés, reste à payer et nombre de jours de retard. L'historique des paiements est affiché et le Super Admin peut enregistrer un règlement partiel ou complet depuis cette modale.

Le téléphone de contact est stocké sur `tenants.phone`. La modale permet au Super Admin de le modifier et de l'enregistrer, puis d'utiliser « Appeler » pour lancer un appel (`tel:`). La migration 19 reprend le téléphone du compte propriétaire lorsqu'il existe ; ce numéro peut ensuite être remplacé par le numéro direct du commerce. Si aucun numéro n'est renseigné, compléter le champ avant d'appeler.


## 15. Contrat tarifaire, historique et traçabilité

La migration `20261205230000_commercial_contracts_and_audit.sql` introduit un tarif contractuel figé sur chaque abonnement. Les prochaines factures utilisent le montant et la remise enregistrés à l'affectation, même si le tarif du catalogue est modifié par la suite. Pour modifier le tarif d'un commerce déjà abonné, il faut effectuer une nouvelle opération commerciale explicite ; modifier simplement la fiche de l'offre ne doit pas être interprété comme un accord de changement de prix.

La création/actualisation d'une offre personnalisée active et son affectation initiale sont maintenant regroupées dans une seule RPC transactionnelle : si l'affectation ou la première facture échoue, la création de l'offre est également annulée.\n\nL'historique `tenant_subscription_history` conserve les valeurs précédentes et nouvelles lors d'un changement d'abonnement. Le journal `commercial_operation_logs` centralise les événements commerciaux et financiers avec leur résultat, leur auteur, leur date, leur motif éventuel, leur message et leurs détails.

Les triggers SQL enregistrent automatiquement les insertions et mises à jour de factures et de paiements. Les actions serveur doivent également journaliser les refus de validation et les erreurs RPC après le rollback, car une entrée créée dans une transaction qui échoue serait elle-même annulée.

Statuts du journal :
- `ok` : opération effectuée ;
- `ko` : opération refusée par une règle ou une validation ;
- `review` : répétition idempotente ou situation qui nécessite une vérification ;
- `system_error` : erreur technique à investiguer.

Cette étape ne fournit pas encore l'écran de consultation du journal ni le tableau de supervision des exécutions Cron. Elle ne prouve pas non plus que le job planifié est actif sur le projet Supabase.


### Consulter les opérations OK, KO et à revoir

Dans **Abonnements et paiements**, le panneau **Journal des opérations commerciales** affiche les 100 événements les plus récents. Il distingue :
- **OK** : écriture ou opération enregistrée ;
- **KO** : opération refusée, avec code motif et message ;
- **À revoir** : événement idempotent ou situation nécessitant une vérification ;
- **Erreur système** : erreur technique remontée par une action instrumentée.

Ouvrir **Détails de l’opération** pour consulter les métadonnées enregistrées. Les créations/mises à jour de factures et de paiements sont inscrites automatiquement. Les créations/modifications, activations/désactivations/suppressions d'offres, l'affectation d'abonnement et les opérations de paiement ont également une première instrumentation des résultats et des refus. Le panneau « Surveillance de la facturation automatique » affiche les métriques de la dernière exécution : commerces examinés, factures créées, erreurs et statut. Les dix dernières exécutions sont chargées pour cette vue. Il affiche une alerte si aucune exécution n'a été enregistrée depuis plus de 36 heures. Les erreurs sont enregistrées par commerce et n'empêchent pas volontairement le traitement des autres abonnements. Une absence totale d'exécution reste à contrôler via Supabase Cron : le panneau signale l'absence de runs enregistrés, mais n'envoie pas encore d'alerte externe. Le journal des opérations n'est pas encore exhaustif pour toutes les actions Super Admin.


## 16. Recette obligatoire avant ouverture commerciale

Ces scénarios doivent être exécutés sur un projet Supabase de test après application ordonnée des migrations. Ils ne sont pas déclarés réussis par la simple présence du code.

### Contrats et affectations
- [ ] Affecter une offre standard mensuelle : une seule première facture doit être créée avec le tarif contractuel et une échéance à J+15.
- [ ] Répéter exactement la même affectation : aucune nouvelle facture ni nouvel abonnement ne doit être créé ; l'événement doit être visible comme répétition idempotente.
- [ ] Changer d'offre après une période déjà facturée : le chevauchement est refusé avec un motif explicite et un événement KO persistant.
- [ ] Créer une offre personnalisée active : offre, affectation, historique et première facture doivent réussir ensemble ; provoquer volontairement un échec doit annuler l'ensemble.
- [ ] Modifier le prix catalogue d'une offre existante : le tarif contractuel des abonnements déjà affectés ne doit pas changer.\n- [ ] Modifier les fonctionnalités du catalogue : les droits des contrats existants restent identiques ; seuls les nouveaux contrats reçoivent le nouveau périmètre.\n- [ ] Désactiver une offre : les contrats existants gardent leurs droits et leur facturation, mais une nouvelle affectation est refusée.
- [ ] Vérifier l'historique avant/après, l'auteur, la date et les détails de chaque changement.

### Périodes et génération automatique
- [ ] Vérifier les débuts au 28, 29, 30 et 31 du mois.
- [ ] Vérifier le cycle janvier/février/mars et les mois de 30 jours : le jour d'ancrage ne doit pas dériver.
- [ ] Vérifier le 29 février sur une année bissextile et le cycle annuel suivant.
- [ ] Exécuter deux fois la génération quotidienne : aucune facture ne doit être dupliquée.
- [ ] Vérifier qu'une facture annulée réserve toujours sa période et qu'elle n'est pas recréée automatiquement.
- [ ] Provoquer une erreur sur un commerce : les autres commerces doivent continuer à être traités et le run doit apparaître en statut partiel.
- [ ] Vérifier les compteurs du run, les erreurs par commerce et l'alerte si aucune exécution n'a été enregistrée depuis 36 heures.

### Paiements et annulations
- [ ] Envoyer deux fois la même clé d'idempotence avec le même paiement : le même identifiant de règlement doit être retourné.
- [ ] Réutiliser la clé avec un autre montant ou une autre facture : la requête doit être refusée.
- [ ] Enregistrer plusieurs paiements partiels : le solde doit être recalculé en base.
- [ ] Dépasser le solde restant : le paiement est refusé, aucun règlement n'est ajouté et l'événement KO est visible.
- [ ] Annuler un règlement : le motif, l'auteur et la date doivent être conservés et affichés ; le solde et le statut de facture doivent être recalculés.
- [ ] Réessayer d'annuler le même règlement : l'opération est refusée et expliquée.

### Sécurité et cohérence
- [ ] Vérifier qu'un utilisateur non Super Admin ne peut ni lire ni écrire les journaux commerciaux, l'historique ou les runs.
- [ ] Vérifier qu'aucune donnée de commerce n'est acceptée comme preuve d'autorisation depuis le navigateur.
- [ ] Comparer les totaux de factures, paiements confirmés et soldes restants avec les calculs SQL.
- [ ] Vérifier que les migrations 17 à 20 sont appliquées une seule fois et que le job pg_cron est réellement présent et actif.


## 17. Désactiver une offre sans couper les contrats existants

Désactiver une offre signifie qu'elle n'est plus disponible pour les nouvelles affectations. Les commerces déjà abonnés conservent leurs droits et leur facturation selon le contrat enregistré. La désactivation du catalogue ne suspend donc pas les abonnements existants. Pour arrêter ou remplacer un abonnement, utiliser une opération explicite d'affectation/changement de contrat ; l'historique conserve les valeurs précédentes et nouvelles.


## Limites d'utilisation par offre

Chaque offre commerciale comporte deux limites configurables :

- **Programmes de fidélité** : nombre total de programmes qu'un commerce peut créer. Les programmes désactivés continuent de compter.
- **Clients inscrits** : nombre de clients distincts enregistrés dans le commerce, tous programmes confondus. Un même client inscrit à plusieurs programmes ne compte qu'une fois.

Pour chaque limite, renseignez un entier positif ou cochez **Illimité**. La valeur illimitée est enregistrée en base sous forme de `NULL`. Les valeurs sont copiées dans le contrat au moment de l'affectation de l'offre ; une modification ultérieure du catalogue n'altère pas les limites d'un abonnement déjà en cours.

Les dépassements sont bloqués par PostgreSQL lors de la création d'un client ou d'un programme, et non uniquement par un contrôle visuel dans le navigateur.


## Création d'un commerce avec son abonnement

Le formulaire de création demande maintenant l'offre standard ou permet de définir une offre personnalisée dans le même formulaire, puis la périodicité mensuelle/annuelle et la date de début. La validation crée le compte et le commerce, affecte l'offre et déclenche la génération de la première facture. Si l'affectation échoue, le commerce et le compte Auth sont nettoyés ; si le nettoyage échoue, un contrôle manuel est nécessaire.

Le programme initial est créé avec des valeurs par défaut techniques. Le commerçant le configure ensuite dans son espace, rubrique **Programme**. Le Super Admin ne définit plus les règles de fidélité du commerce lors de sa création.
