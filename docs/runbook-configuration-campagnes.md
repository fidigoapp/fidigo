# Fidigo — Runbook de configuration et de test des campagnes Web Push

Ce document est la checklist opérationnelle à reprendre lors d'une nouvelle installation, d'un changement d'environnement ou avant un test de campagne. Il complète [le guide technique Web Push](./web-push-campaigns.md).

> **Périmètre :** cette procédure concerne l'environnement Preview de Vercel et le projet Supabase associé. Refaire les étapes de configuration pour Production séparément. Ne jamais copier une clé privée dans GitHub, dans le navigateur ou dans une conversation.

## 1. État de départ et prérequis

- [ ] Confirmer le bon projet Supabase et le bon environnement Vercel (Preview ou Production).
- [ ] Vérifier que les migrations précédentes sont appliquées dans l'ordre, notamment les migrations 21 à 27 avant les migrations marketing 28 à 32. Ne pas rejouer une migration déjà exécutée.
- [ ] Vérifier que les migrations 28 à 32 sont appliquées :
  - 28 — `20261206160000_web_push_campaigns.sql`
  - 29 — `20261206170000_allow_marketing_campaign_offer_feature.sql`
  - 30 — `20261206180000_sync_offer_feature_entitlements.sql`
  - 31 — `20261206190000_marketing_audience_segments.sql`
  - 32 — `20261206200000_fix_merchant_customer_email_validation.sql` (correctif du RPC d'inscription client).
- [ ] Vérifier que le domaine de test est servi en HTTPS. Les notifications Web Push nécessitent un contexte sécurisé (localhost est généralement accepté pour le développement local).

**Important :** le fait qu'un fichier SQL soit présent dans GitHub ne signifie pas qu'il a été exécuté dans Supabase. Vérifier l'historique réel des migrations dans le projet Supabase.

## 2. Générer une paire de clés VAPID

À faire une seule fois par paire/environnement de clés, sauf rotation volontaire :

```bash
node -v
npx web-push generate-vapid-keys
```

Conserver les deux valeurs dans un gestionnaire de secrets :

- **Public Key** : peut être utilisée par le navigateur.
- **Private Key** : secret serveur strictement confidentiel.

Ne pas générer une nouvelle paire à chaque déploiement : la clé publique utilisée par l'application et les clés configurées sur Supabase doivent correspondre.

## 3. Configurer Vercel

Dans Vercel, ouvrir le projet Fidigo puis **Settings → Environment Variables**.

Créer :

| Variable | Valeur | Environnement |
|---|---|---|
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | La clé publique VAPID | Preview et Production (selon les environnements activés) |

Enregistrer puis redéployer l'environnement concerné pour que la variable soit disponible dans le build Next.js. Ne jamais ajouter la clé privée VAPID ici.

## 4. Configurer les secrets Supabase

Dans le bon projet Supabase, ouvrir **Edge Functions → Secrets** et ajouter :

| Secret | Valeur |
|---|---|
| `VAPID_PUBLIC_KEY` | La même clé publique que dans Vercel |
| `VAPID_PRIVATE_KEY` | La clé privée VAPID |
| `VAPID_SUBJECT` | Un contact réel, par exemple `mailto:notifications@votre-domaine.tld` |

Remplacer l'adresse d'exemple par une adresse de contact réellement contrôlée par Fidigo.

Supabase fournit normalement à l'environnement Edge Function les variables `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY`. Ne pas exposer la clé `service_role` au navigateur et ne pas la committer.

## 5. Déployer l'Edge Function

Depuis la racine du dépôt, avec Supabase CLI installé et le projet correctement lié :

```bash
supabase link --project-ref <PROJECT_REF>
supabase functions deploy send-push-campaign
```

La commande `supabase link` est à exécuter si le dépôt local n'est pas encore lié au bon projet. Vérifier le nom du projet avant de déployer pour éviter d'envoyer des campagnes depuis le mauvais environnement.

La fonction déployée est :

`supabase/functions/send-push-campaign/index.ts`

Elle traite :
- un envoi immédiat avec `{"campaign_id":"UUID"}` ;
- les campagnes programmées arrivées à échéance avec `{"dispatch_due":true}`.

## 6. Activer la fonctionnalité pour le commerce test

Dans Fidigo, connecté en Super Admin :

1. Ouvrir le catalogue des offres.
2. Vérifier que l'offre affectée au commerce de test possède la fonctionnalité `marketing_campaigns`.
3. Enregistrer les changements.
4. Vérifier que les droits du contrat du commerce ont bien été synchronisés.
5. Se connecter avec le compte commerçant et vérifier que l'entrée **Campagnes** apparaît dans le menu.

Le module ne doit être visible/utilisable que pour les commerces dont l'offre autorise cette fonctionnalité.

## 7. Configurer l'envoi des campagnes programmées

Une campagne programmée ne partira pas automatiquement sans ordonnanceur.

Configurer dans Supabase Cron ou dans un ordonnanceur sécurisé un appel **chaque minute** à l'Edge Function `send-push-campaign`, avec le corps :

```json
{"dispatch_due":true}
```

L'appel doit être authentifié côté serveur avec le jeton `service_role` dans l'en-tête Authorization. Stocker ce jeton dans un coffre de secrets de l'ordonnanceur. Ne pas l'inscrire dans le code client, dans GitHub ou dans une URL publique.

Après configuration, vérifier dans les journaux de l'Edge Function que les exécutions périodiques ont lieu. Sans cet ordonnanceur, les envois immédiats peuvent fonctionner, mais les campagnes programmées resteront en attente.

## 8. Parcours de test de bout en bout

Effectuer le test avec un compte commerçant de test et un appareil/navigateur qui accepte les notifications.

### A. Vérifier le consentement client

- [ ] Ouvrir la carte digitale publique du client sur le domaine HTTPS de test.
- [ ] Vérifier que le commerçant a bien le droit `marketing_campaigns`.
- [ ] Cliquer sur l'activation des notifications.
- [ ] Accepter la permission du navigateur.
- [ ] Vérifier que l'interface indique que les notifications sont activées.
- [ ] Répéter avec un deuxième client si l'on veut tester le ciblage.

Le consentement est individuel : seuls les clients ayant un abonnement Web Push actif peuvent recevoir une campagne.

### B. Tester un envoi immédiat

- [ ] Ouvrir l'espace commerçant → **Campagnes**.
- [ ] Cliquer sur **Créer une campagne**.
- [ ] Saisir un titre et un message courts.
- [ ] Pour le premier test, ne sélectionner aucun filtre d'audience.
- [ ] Enregistrer la campagne comme brouillon puis utiliser l'action d'envoi immédiat, si le parcours de l'interface le propose.
- [ ] Vérifier que la notification apparaît sur l'appareil abonné.
- [ ] Vérifier le statut et les compteurs de livraison dans le tableau des campagnes.

### C. Tester le ciblage

Faire des tests séparés, avec des clients de test dont les données sont connues :

- [ ] Un ou plusieurs programmes de fidélité.
- [ ] Un client sélectionné individuellement.
- [ ] Une durée d'inactivité.
- [ ] Un solde minimum et/ou maximum de points.
- [ ] Un anniversaire dans la période sélectionnée.
- [ ] Un segment enregistré puis réutilisé.

Les critères sélectionnés se cumulent en logique **ET** : le client doit satisfaire tous les filtres choisis, et posséder un abonnement push actif.

### D. Tester une campagne programmée

- [ ] Créer une campagne avec une date/heure future.
- [ ] Vérifier qu'elle apparaît comme programmée.
- [ ] Vérifier que l'ordonnanceur appelle bien `dispatch_due` chaque minute.
- [ ] Après l'heure prévue, vérifier le statut, les compteurs et la réception sur l'appareil.

## 9. Comprendre les résultats et les limites

- Les compteurs indiquent les résultats techniques de livraison, pas la lecture ni le clic sur la notification.
- Le filtre d'inactivité utilise la dernière transaction de fidélité enregistrée ; à défaut, la date de création du profil. Ce n'est pas une détection de visite physique.
- Le filtre de points additionne les soldes de points des cartes actives du client dans le commerce.
- Le filtre anniversaire compare les dates en UTC ; les clients sans date de naissance ne sont pas inclus.
- Le sélecteur individuel charge au maximum 500 clients.
- La liste de campagnes récupère au maximum 100 entrées et l'interface les pagine localement par 10.
- Les segments enregistrés sont propres au commerce. La première version permet de les créer et de les réutiliser, mais pas encore de les modifier ni de les supprimer.
- La compatibilité et le parcours d'autorisation varient selon les navigateurs et appareils. Sur iOS, vérifier les conditions propres à la version et au navigateur utilisés.

## 10. Diagnostic rapide

| Symptôme | Vérifications |
|---|---|
| Le bouton d'activation n'apparaît pas | Offre du commerce, droit `marketing_campaigns`, migration 29/30, carte publique sur HTTPS |
| Le navigateur refuse l'activation | Permission du navigateur, contexte HTTPS, compatibilité de l'appareil |
| L'abonnement est activé mais aucune notification n'arrive | Clés VAPID identiques entre Vercel et Supabase, secrets Supabase, déploiement de l'Edge Function, journaux de fonction |
| L'envoi immédiat échoue | Journaux Edge Function, statut de campagne, secrets VAPID, authentification de l'appel serveur |
| La campagne programmée reste en attente | Ordonnanceur actif, fréquence d'une minute, corps `{"dispatch_due":true}`, authentification service_role |
| Aucun destinataire n'est trouvé | Consentements actifs, filtres d'audience, clients/programmes sélectionnés et données de fidélité |

## 11. Fiche de suivi de l'environnement

Compléter cette fiche après chaque installation ou changement d'environnement. Ne jamais y inscrire de clé ou de jeton secret.

| Élément | Environnement | État / date |
|---|---|---|
| Migrations 21–27 | | |
| Migrations 28–32 | | |
| Paire VAPID générée | | |
| Variable publique Vercel | | |
| Secrets VAPID Supabase | | |
| Edge Function déployée | | |
| Droit `marketing_campaigns` activé sur l'offre test | | |
| Ordonnanceur `dispatch_due` chaque minute | | |
| Test consentement client | | |
| Test envoi immédiat | | |
| Test ciblage | | |
| Test campagne programmée | | |

**Rappel de sécurité :** aucune clé privée, aucun jeton `service_role`, aucun mot de passe ne doit être ajouté à cette fiche.
