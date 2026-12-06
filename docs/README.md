# Documentation Fidigo

Cette documentation sépare les besoins, le produit livré, les procédures d'exploitation et les travaux restants.

## Documents

| Document | Utilité |
|---|---|
| [Documentation fonctionnelle](product-functional-spec.md) | Inventaire des fonctions présentes, règles métier, limites et éléments non disponibles |
| [Guide commercial Super Admin](super-admin-commercial-guide.md) | Affectation des offres, dates, factures et paiements |
| [Brief Stitch UX](stitch-super-admin-ux-prompt.md) | Prompt complet pour concevoir les écrans Super Admin |
| [État d'avancement et roadmap](roadmap.md) | Fonctionnalités codées, validations restantes et prochaines évolutions |
| [Architecture](architecture.md) | Organisation du code, langues et sécurité |
| [Migrations Supabase](database-migrations.md) | Ordre, rôle et procédure d'exécution des migrations |
| [Accès Super Admin](super-admin-access.md) | Authentification, autorisation et support |
| [Guide du Centre d’aide](help-center-guide.md) | Utilisation du Centre d’aide commerçant et gestion éditoriale Super Admin |
| [Corpus des articles](help-center-content.md) | Articles et FAQ initiaux Fidigo |
| [Guide Supabase](../supabase/README.md) | Tables, relations, RPC, RLS et flux métier |

## Règle de gouvernance documentaire

Le cahier des charges v2.0 partagé avec le projet reste la référence des besoins initiaux et des décisions fonctionnelles. Ne pas le remplacer par l'inventaire des fonctions livrées.

À chaque évolution importante :
1. mettre à jour le cahier des charges si une exigence ou une règle métier change ;
2. mettre à jour la documentation fonctionnelle lorsque le comportement réellement disponible change ;
3. mettre à jour le guide opératoire si un parcours utilisateur change ;
4. mettre à jour la documentation des migrations si le schéma ou les RPC changent ;
5. consigner ce qui est codé, migré, testé et déployé séparément.

Une fonction ne doit jamais être présentée comme disponible uniquement parce qu'une maquette, une migration ou une Pull Request existe.
