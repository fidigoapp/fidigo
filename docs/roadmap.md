# Fidigo — état d'avancement et feuille de route

> Mise à jour : décembre 2026. Ce document distingue le code présent, l'intégration Git, l'état Supabase et la validation réelle.

## 1. Comment interpréter l'avancement

Une fonctionnalité passe par plusieurs états indépendants :

1. **Spécifiée** : règle décrite dans le cahier des charges.
2. **Codée** : pages, composants et opérations sont présents dans une branche Git.
3. **Intégrée** : Pull Request fusionnée dans main.
4. **Migrée** : SQL exécuté dans le projet Supabase cible.
5. **Testée** : parcours fonctionnel, sécurité et cas d'erreur vérifiés.
6. **Déployée** : version disponible et contrôlée en production.

Ne pas utiliser le mot « terminé » si seul le code existe.

## 2. Fonctionnalités développées dans le dépôt

| Domaine | Fonctionnalités codées | Validation à conserver |
|---|---|---|
| Authentification | Connexion commerçant, espace Super Admin distinct | Vérifier le fournisseur OTP SMS et les parcours réels |
| Commerces | Création, consultation, activation et suspension | Tester les permissions et les comptes propriétaires |
| Support | Ouverture temporaire d'un espace commerçant par Super Admin | Tester expiration, fermeture et audit |
| Fidélité | Points, tampons, cartes QR, récompenses, transactions | Tests de bout en bout et isolation entre commerces |
| Clients | Ajout manuel, inscription publique, carte digitale | Vérifier migrations et parcours mobile |
| Personnalisation | Logo, couleurs, textes, carte, inscription et textes PWA | Tester upload Storage, aperçu et rendu FR/RTL |
| Super Admin — offres | Offres standards/personnalisées, prix, remises, fonctionnalités | Vérifier affectations et droits réels |
| Synchronisation des offres | Migration 30 : propagation des fonctionnalités modifiées aux abonnements concernés (tous les abonnés d'une offre standard, un seul commerce pour une offre personnalisée), avec historique | Appliquer la migration 30 puis tester activation/désactivation d'une fonctionnalité sur les deux types d'offres |
| Marketing Web Push | Consentement client, Service Worker, tableau paginé, modale de création, ciblage par client/programme/inactivité/points/anniversaire, segments réutilisables (migration 31) et Edge Function d'envoi présents dans la branche | Appliquer les migrations 28 à 31 selon l'état réel de la base, configurer les clés VAPID, déployer l'Edge Function, créer le Cron sécurisé et tester sur appareils réels |
| Super Admin — facturation | Facture initiale automatique à l'affectation, génération récurrente mensuelle/annuelle par Supabase Cron, échéance à J+15, paiements partiels/complets, synthèse et alertes de retard | Appliquer la migration 18, vérifier le job pg_cron, tester idempotence, rattrapage, échéances et paiements |
| Accès par offre | Vérification serveur des fonctionnalités ; date de début et gate dans la migration 17 de la branche PR19 | Migration 17 non intégrée à main à la date de cette branche ; tests d'accès à réaliser |
| UX commerciale | Refonte liste commerces / fiche commerce, catalogue d'offres et affectation centralisée | Relecture métier, build, lint et tests manuels requis |
| Centre d’aide | Page commerçant protégée avec recherche, catégories, lecture d’articles et FAQ ; CMS Super Admin pour catégories et articles ; corpus initial 20 guides + 7 FAQ ; migration 35 | Appliquer la migration 35, tester RLS et les parcours FR/RTL, compléter/revoir les traductions arabes, exécuter build/lint et déployer |

## 3. Points à vérifier avant lancement

- Confirmer l'ordre et l'exécution effective de chaque migration sur le projet Supabase cible, notamment la migration 35 du Centre d’aide.
- Confirmer que le fournisseur SMS est configuré si la connexion commerçant doit utiliser un OTP par SMS.
- Tester l'isolation RLS avec au moins deux commerces distincts.
- Tester les actions de fidélité, les cartes bloquées et les récompenses.
- Tester les offres : création, modification, affectation, changement d'offre et date de début.
- Tester le blocage d'accès d'un commerce sans offre active.
- Tester une facture, un paiement partiel, le paiement du solde et l'annulation d'un règlement.
- Vérifier les journaux d'audit.
- Exécuter npm run build et npm run lint.
- Tester les écrans sur ordinateur, tablette et téléphone, en français et en arabe RTL, y compris la recherche et la lecture du Centre d’aide.
- Effectuer un pilote avec des commerces réels avant commercialisation.

## 4. Fonctionnalités à développer ou à décider

### Commercial et facturation
- Déployer et valider la génération automatique des factures à chaque cycle mensuel/annuel (migration 18 de la PR19, première facture à l'affectation et tâche Supabase pg_cron quotidienne).
- Notifications externes (e-mail/SMS) de retard, en complément des alertes visibles dans le tableau de bord.
- Quotas numériques contrôlés côté serveur, notamment le nombre de clients actifs.
- Affichage de la consommation et alertes de seuil.
- Paiement en ligne via un prestataire compatible avec la Tunisie.
- Prélèvement bancaire / paiement automatique et renouvellement commercial automatique, distincts de la génération automatique des factures.
- Factures fiscales, reçus et export comptable conformes.
- Relances et notifications.
- Remboursements, avoirs et rapprochement bancaire.
- Politique d'impayé, période de grâce et suspension automatisée éventuelle.

### Produit et fidélité
- Parcours opérationnels des réseaux de fidélité collectifs.
- Intégrations caisse / POS.
- Parrainage et campagnes marketing avancées (segmentation comportementale, automatisations et A/B tests).
- Statistiques avancées et segmentation.
- Apple Wallet et Google Wallet.
- Application native, si une étude d'usage le justifie.
- Gestion avancée des employés et permissions fines.

### Opérations et conformité
- Politique de confidentialité, conditions d'utilisation et conservation des données.
- Processus d'export/suppression des données personnelles.
- Sauvegardes et tests de restauration.
- Procédures de support et de gestion des incidents.

## 5. Règle de mise à jour

À chaque Pull Request importante :
- mettre à jour la documentation fonctionnelle ;
- ajouter ou corriger les migrations et leur documentation ;
- mettre à jour ce tableau ;
- préciser ce qui est codé, fusionné, migré, testé et déployé ;
- ne jamais déclarer une fonctionnalité disponible sur la seule base d'une maquette ou d'un commit.
