# Fidigo — Web Push et campagnes marketing

> **Checklist de configuration à conserver :** [Runbook de configuration et de test des campagnes](./runbook-configuration-campagnes.md). Il détaille les étapes VAPID, Vercel, secrets Supabase, déploiement Edge Function, ordonnanceur et tests de bout en bout.

Ce guide décrit la configuration du module de notifications navigateur. Le consentement du client est obligatoire. Une campagne n'est envoyée qu'aux abonnements actifs du commerce et uniquement aux clients correspondant aux critères d'audience enregistrés.

## Éléments codés dans la branche

- Migration 28 : abonnements, campagnes, journal de livraison, RPC publiques de consentement/révocation et RPC commerçant.
- Carte client : bouton d'activation/révocation des notifications, affiché uniquement si l'offre du commerce inclut `marketing_campaigns`.
- Service Worker `public/sw.js` : affichage des notifications avec le nom du commerce et son logo (si configuré), et ouverture uniquement d'une destination explicitement renseignée.
- Manifest PWA personnalisé par carte : le nom, l'icône, le favicon et l'URL de démarrage proviennent du commerce lié au jeton de carte. L'application ajoutée à l'écran d'accueil ouvre directement la carte client, jamais le dashboard commerçant.
- Espace commerçant `/campaigns` : tableau de campagnes avec recherche, filtre par statut et pagination (10 lignes par page), modale de création avec indicateur de chargement, prévention des doubles soumissions via identifiant de requête réutilisé côté SQL, états de chargement pour envoyer/annuler/archiver/restaurer. Les campagnes terminées peuvent être archivées puis restaurées ; leur historique et leurs statistiques sont conservés.\n- Page publique `/fr/notification/[campaignId]` : route hors de l’espace marchand protégé, accessible sans authentification. Elle affiche uniquement le titre, le message et l’identité du commerce. La RPC publique autorise `anon` et ne retourne aucune donnée de ciblage ou de clientèle ; seules les campagnes en cours d’envoi ou envoyées sont visibles.
- Ciblage avancé : tous les abonnés, programmes, clients sélectionnés individuellement, inactivité depuis un nombre de jours, solde total de points minimum/maximum et anniversaires aujourd’hui ou dans les 7/15/30 prochains jours. Les critères choisis se cumulent (ET).
- Migration 31 : enregistrement de segments nommés réutilisables par commerce. La création d'une campagne peut enregistrer le ciblage courant ou réutiliser un segment existant.
- Edge Function `send-push-campaign` : distribution Web Push, comptage des envois/échecs et révocation des endpoints expirés.

## Configuration nécessaire

### 1. Générer les clés VAPID

Générer une paire de clés VAPID avec un outil compatible Web Push (par exemple la commande `npx web-push generate-vapid-keys`). La clé publique est destinée au navigateur ; la clé privée est un secret serveur et ne doit jamais être exposée dans le code client.

### 2. Configurer l'application web

Dans l'environnement de déploiement Next.js, ajouter :

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` : clé publique VAPID.

Redéployer l'application après ajout de cette variable. L'action serveur normalise l'URL Supabase en retirant un éventuel slash final avant d'appeler l'Edge Function.

### 3. Configurer Supabase Edge Functions

Définir les secrets de la fonction :

- `VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` (par exemple `mailto:notifications@fidigo.app`)

Les variables `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont fournies à l'environnement Edge Function par Supabase. Ne pas placer la clé privée VAPID ni la clé service_role dans le navigateur.

Déployer la fonction depuis la racine du dépôt :

```bash
supabase functions deploy send-push-campaign
supabase secrets set VAPID_PUBLIC_KEY="..." VAPID_PRIVATE_KEY="..." VAPID_SUBJECT="mailto:notifications@fidigo.app"
```

### 4. Activer le droit commercial

Dans le catalogue Super Admin, activer la fonctionnalité `marketing_campaigns` pour les offres qui doivent inclure le marketing Web Push. Le contrôle est effectué côté serveur par les RPC.

### 5. Programmer les campagnes

La fonction accepte deux formes d'appel interne :

- `{"campaign_id":"UUID"}` : envoi immédiat d'un brouillon.
- `{"dispatch_due":true}` : recherche et distribution des campagnes programmées arrivées à échéance (maximum 25 par exécution).

L'appel doit être authentifié avec le jeton service_role dans l'en-tête Authorization. Programmer l'appel `dispatch_due` chaque minute avec Supabase Cron ou un ordonnanceur sécurisé. Stocker le jeton dans un coffre de secrets ; ne jamais l'inscrire en clair dans un dépôt Git ou un script public.

## Android : installation et activation des notifications

- Ouvrir le lien de la carte dans Chrome ou Samsung Internet, de préférence dans le navigateur complet plutôt que dans un navigateur intégré à une application.
- Lors de la première visite sur un téléphone Android, Fidigo affiche automatiquement un guide adapté au navigateur détecté (Chrome, Samsung Internet, Edge ou Firefox).
- Dans Chrome, ouvrir le menu ⋮ puis choisir **Installer l’application** ou **Ajouter à l’écran d’accueil** selon la version du navigateur. Dans Samsung Internet, ouvrir le menu ☰ puis **Ajouter page à > Écran d’accueil**. Dans Edge, utiliser **Ajouter au téléphone** ou **Installer** si proposé. Dans Firefox, l’option dépend de la version ; si elle n’est pas disponible, ouvrir le lien dans Chrome ou Samsung Internet.
- Confirmer l’installation, puis ouvrir la carte depuis l’icône Fidigo si le navigateur le demande.
- Revenir à la carte et toucher **Activer les notifications**, puis accepter la demande du navigateur/Android.
- Si l’autorisation a été refusée, l’utilisateur doit l’autoriser dans les paramètres Android de l’application navigateur et dans les paramètres de notifications du site Fidigo.

### Scan du QR code d’inscription sur Android

Le QR code d’inscription encode déjà l’URL complète de la page publique d’inscription. Selon l’application Caméra et la version Android, le téléphone peut afficher une bannière ou simplement le lien détecté. L’utilisateur doit toucher cette bannière ou ce lien pour ouvrir la page dans le navigateur. Un site web ne peut pas forcer l’application Caméra native à ouvrir automatiquement un lien sans cette action, car ce comportement est contrôlé par Android et l’application de scan.

## iPhone : installation et activation des notifications

- Sur iOS/iPadOS 16.4 ou plus récent, plusieurs navigateurs iPhone (Safari, Chrome, Edge et Firefox notamment) peuvent proposer l'ajout à l'écran d'accueil depuis leur menu de partage. Le libellé et l'emplacement exact varient selon le navigateur.
- Ouvrir le menu **Partager**, choisir **Ajouter à l'écran d'accueil** ou **Sur l'écran d'accueil**, puis confirmer avec **Ajouter**. Si l'option n'est pas proposée, ouvrir le lien dans Safari et recommencer.
- Ouvrir ensuite la carte depuis l'icône Fidigo créée sur l'écran d'accueil.
- Pour les notifications Web Push, iOS/iPadOS 16.4 ou plus récent est nécessaire : depuis la carte ouverte comme application installée, toucher **Activer les notifications**, puis accepter la demande iOS.
- Si l'autorisation a déjà été refusée, l'utilisateur doit la réactiver dans les réglages de notifications de l'app web installée.

## Détection du navigateur et bouton d'installation

Le composant d'installation reconnaît les principaux navigateurs mobiles : Safari, Chrome, Edge, Firefox, Samsung Internet, Opera, Brave, Vivaldi, DuckDuckGo, Aloha, Ecosia, Qwant, Orion, Arc et Onion Browser, ainsi que plusieurs navigateurs intégrés aux applications sociales (par exemple Instagram, Facebook, WhatsApp, TikTok, LinkedIn, Snapchat et X/Twitter). La détection repose sur le User-Agent : certains navigateurs peuvent masquer leur identité ou utiliser une chaîne non reconnue ; dans ce cas, Fidigo affiche des instructions génériques plutôt que de bloquer l'accès.

- Lorsque le navigateur déclenche `beforeinstallprompt`, le bouton Fidigo lance la boîte de dialogue native d'installation.
- Lorsque cet événement n'existe pas (notamment Safari et Firefox), le bouton ouvre un guide manuel adapté au système et au navigateur.
- Dans un navigateur intégré à une application, le guide demande d'ouvrir la page dans le navigateur complet.
- Le guide automatique s'affiche une seule fois lors de la première visite mobile ; le bouton permet de le rouvrir ensuite.
- Le guide est affiché en français ou en arabe selon la langue du téléphone lorsqu'elle est prise en charge ; sinon, il reprend la langue de la carte.

La disponibilité du bouton natif dépend du navigateur, de la version du système, du manifeste et des critères d'installation de la PWA. Un guide manuel ne garantit pas que chaque navigateur propose une installation. Les tests sur appareils et navigateurs réels restent nécessaires avant la mise en production.

## Limites de la première version

- Les critères de ciblage sont combinés en logique ET. Les notifications ne sont envoyées qu’aux clients qui ont un abonnement Web Push actif et qui correspondent à tous les critères sélectionnés.
- Le filtre « inactivité » utilise la date de la dernière transaction de fidélité enregistrée ; à défaut, la date de création du profil client. Il ne représente pas une présence physique détectée en magasin.
- Le filtre de points additionne les soldes de points des cartes actives du client dans ce commerce.
- Le filtre anniversaire repose sur `customers.birth_date` et compare les anniversaires à venir en UTC. Les clients sans date de naissance ne sont pas inclus.
- Le sélecteur individuel charge au maximum les 500 premiers clients du commerce ; une recherche s’effectue dans cette liste chargée.
- Les segments enregistrés sont propres au commerce et réutilisables ; la première version ne propose pas encore de modification ni de suppression d'un segment. La liste des campagnes récupérée par la RPC est limitée à 100 entrées, avec pagination locale de 10 lignes.
- Les notifications affichent le nom du commerce comme titre, le titre de campagne et son message dans le texte, et le logo du commerce comme icône lorsque son URL publique est disponible. Sans URL de destination, un appui ferme la notification sans ouvrir de page. Avec une URL Fidigo HTTPS, le Service Worker tente de retrouver la page exacte déjà ouverte et de la mettre au premier plan ; sinon, il ouvre la destination dans une nouvelle fenêtre. Les destinations externes ou non HTTPS sont refusées. Le système Web Push ne permet pas de désactiver physiquement le geste d'appui sur toutes les plateformes.
- Le manifeste est personnalisé pour chaque carte client : le nom proposé est celui du commerce, l'icône et le favicon utilisent son logo public, et l'ouverture depuis l'écran d'accueil revient directement sur cette carte. Sur iPhone, après déploiement, il faut supprimer l'ancienne icône Fidigo de l'écran d'accueil puis réinstaller la carte depuis Safari pour qu'iOS récupère le nouveau nom et le nouveau logo.
- Les statistiques sont les résultats techniques de livraison renvoyés par le fournisseur push ; elles ne prouvent pas qu'une notification a été lue ou cliquée.
- Les navigateurs et appareils doivent prendre en charge les notifications Web Push. Sur iOS, les conditions d'installation et de permission dépendent de la version d'iOS et du navigateur.
- Les campagnes programmées ne partent pas tant que l'ordonnanceur n'appelle pas la fonction.
- Les tests sur appareils réels, la vérification des clés VAPID, la configuration du cron et le build/lint restent à effectuer avant production.


## Archivage des campagnes

Les campagnes envoyées, partiellement envoyées, en échec ou annulées peuvent être archivées depuis l’historique. Elles sont alors masquées de la vue principale et accessibles dans la vue **Archives**, où elles peuvent être restaurées. L’archivage est réversible : il ne supprime ni la campagne ni ses lignes de livraison. Les campagnes en brouillon, programmées ou en cours d’envoi ne peuvent pas être archivées.


### Présentation des filtres de campagnes

La barre de recherche, le bouton d’archives et le filtre de statut sont présentés dans une grille responsive : empilés sur petit écran et alignés avec des hauteurs cohérentes sur écran large. Le titre et la description restent sur leur propre ligne afin de préserver la lisibilité.
