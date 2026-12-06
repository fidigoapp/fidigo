# Guide du Centre d’aide Fidigo

## 1. Objectif et accès

Le Centre d’aide est un espace de documentation intégré à Fidigo pour les commerçants connectés. Il n’est pas destiné aux visiteurs publics.

- **Commerçant :** le lien « Centre d’aide » dans le menu latéral ouvre `/[locale]/help`.
- **Article :** chaque article possède une URL `/[locale]/help/[slug]`.
- **Super Admin :** la gestion éditoriale se trouve dans `/[locale]/super-admin/help-center`.

Les routes commerçant sont incluses dans le groupe protégé `(merchant)`. La gestion éditoriale vérifie le rôle Super Admin côté serveur. Les politiques RLS protègent aussi les tables : les commerçants lisent uniquement les contenus publiés ; les comptes actifs de `platform_admins` peuvent gérer les catégories et les articles. Les pages du Centre d’aide utilisent `createClient()`, qui lit les cookies de session via `cookies()` de Next.js ; il n’est donc pas nécessaire d’ajouter `connection()` pour forcer le rendu dynamique.

## 2. Fonctionnalités de consultation

La page principale propose :
- une recherche dans les titres, résumés, contenus et mots-clés des articles publiés ;
- une navigation par catégories ;
- des cartes d’articles qui ouvrent la page de lecture ;
- une FAQ intégrée comme catégorie.

La recherche est effectuée dans le navigateur sur le corpus publié chargé pour le compte. Elle ne recherche pas dans les brouillons. Le catalogue initial contient 20 guides et 7 questions fréquentes répartis dans 9 catégories.

## 3. Gérer les catégories (Super Admin)

1. Ouvrir **Super Admin → Centre d’aide**.
2. Choisir l’onglet **Catégories**.
3. Créer une catégorie ou modifier une catégorie existante.
4. Renseigner le nom français, le slug et, si disponible, le libellé et la description en arabe tunisien.
5. Définir l’ordre d’affichage.
6. Laisser la catégorie active pour l’afficher aux commerçants.
7. Enregistrer.

Une catégorie contenant des articles ne peut pas être supprimée. Déplacer ou supprimer ses articles avant de supprimer la catégorie. Une catégorie inactive et ses articles ne doivent plus être présentés dans le catalogue commerçant.

## 4. Rédiger et publier un article

1. Ouvrir **Super Admin → Centre d’aide → Articles**.
2. Choisir **Nouvel article**.
3. Renseigner le titre français, le slug, la catégorie, le résumé et le contenu français.
4. Ajouter les mots-clés séparés par des virgules.
5. Renseigner la traduction arabe tunisienne lorsqu’elle a été relue.
6. Définir l’ordre d’affichage.
7. Enregistrer en **Brouillon** pour continuer plus tard, ou en **Publié** pour rendre l’article visible aux commerçants.

Les champs français et le contenu français sont obligatoires. Les champs arabes sont facultatifs. Lorsqu’une traduction arabe est absente, l’interface utilise le texte français de repli ; ne considérez donc pas le catalogue comme entièrement traduit tant que les contenus arabes n’ont pas été complétés et relus.

### Mise en forme du contenu

L’éditeur accepte du texte simple avec quelques conventions :
- une ligne vide sépare les paragraphes ;
- une ligne commençant par `- ` crée un élément de liste à puces ;
- une ligne commençant par `1. `, `2. `, etc. crée une liste numérotée ;
- `## Titre` crée un sous-titre ;
- `**texte**` met le texte en gras.

Le contenu n’accepte pas de HTML libre. N’insérez pas de scripts, de code HTML ou de données personnelles de clients.

## 5. Bonnes pratiques éditoriales

- Un article répond à une seule question ou explique une seule tâche.
- Formuler le titre comme une action : « Ajouter un client », « Archiver une campagne ».
- Commencer par une phrase qui explique le résultat attendu.
- Numéroter les étapes dans l’ordre réel de l’interface.
- Mentionner les droits d’offre nécessaires lorsqu’une fonction est conditionnelle.
- Distinguer une fonction présente dans le code d’une fonction réellement migrée, configurée, testée et déployée.
- Ajouter des captures issues de la version déployée, jamais des maquettes présentées comme réelles.
- Ne pas inventer d’adresse e-mail, de numéro ou d’horaire de support.
- Relire le contenu après chaque changement d’interface.

## 6. Langues

Les interfaces du Centre d’aide et de l’éditeur sont disponibles en français et en arabe tunisien (RTL). Le schéma permet de stocker les titres, résumés, descriptions et contenus dans les deux langues.

Le corpus initial est rédigé en français. Les champs de traduction des articles sont volontairement laissés vides jusqu’à validation éditoriale. Les catégories initiales possèdent des libellés arabes. L’affichage de secours en français évite les articles vides, mais ne remplace pas une traduction complète.

## 7. Modèle de données

- `help_categories` : slug, titres/descriptions FR et ar-TN, ordre, état actif.
- `help_articles` : catégorie, slug, titres/résumés/contenus FR et ar-TN, tags, ordre, statut, auteur et dates.
- Statuts d’article : `draft` et `published`.
- Les catégories sont ordonnées par `position`, puis les articles par `position` et titre.
- Les slugs sont uniques et limités aux lettres minuscules, chiffres et tirets.

La migration de création est `supabase/migrations/20261207090000_help_center.sql`. Consulter [la documentation des migrations](database-migrations.md) avant de l’appliquer.

## 8. Vérifications avant mise en production

- Appliquer la migration 35 sur le bon projet Supabase.
- Vérifier que les commerçants authentifiés voient les articles publiés et ne voient jamais les brouillons.
- Vérifier qu’un utilisateur non commerçant ne peut pas lire le contenu via les tables.
- Vérifier qu’un commerçant ne peut pas créer, modifier ou supprimer un article.
- Vérifier qu’un compte Super Admin actif peut créer, modifier, publier, dépublier et supprimer catégories/articles.
- Vérifier qu’un compte absent/inactif de `platform_admins` ne peut pas ouvrir l’éditeur.
- Tester la recherche par titre, résumé, corps et mot-clé.
- Tester les slugs, les accents, les catégories inactives et les catégories non vides.
- Tester les deux locales et le sens RTL.
- Tester les écrans sur mobile et ordinateur.
- Compléter et faire relire les traductions arabes avant d’annoncer un support éditorial complet en arabe.

**État du développement :** le code et la migration sont présents dans la branche `feat/help-center-and-documentation`. Cela ne prouve ni l’exécution de la migration, ni le passage du build/lint, ni les tests RLS, ni le déploiement.

## 9. Thème visuel

Le Centre d’aide doit utiliser les variables du thème global Fidigo : `bg-primary`, `text-primary-foreground`, `bg-primary-container`, `bg-muted`, `text-secondary-text`, `border-border` et les états de focus basés sur `ring-primary`. Les catégories sélectionnées, les filtres et l’entrée active du menu doivent partager le même langage visuel. Éviter les couleurs bleues codées en dur et les fonds d’icônes décoratifs qui ne sont pas utilisés ailleurs dans l’application.

