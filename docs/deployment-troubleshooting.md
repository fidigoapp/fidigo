# Dépannage du build et déploiement Vercel

## Erreurs TypeScript de compilation

Si Vercel affiche `Failed to type check` après `Compiled successfully`, le code Next.js a été compilé mais TypeScript a détecté des incompatibilités qui empêchent le déploiement.

Correctifs appliqués sur la branche `feat/commercial-offer-usage-limits-and-onboarding` le 6 décembre 2026 :

- La déclaration locale du module `qrcode` accepte désormais les options de couleur `color.dark` et `color.light`, utilisées par les QR codes de la carte client, de l'aperçu client et du QR d'inscription.
- L'aperçu de l'espace client utilise le type de langue centralisé `Locale` (`fr` ou `ar-TN`) au lieu d'un type incompatible (`fr` ou `ar`).
- Les badges de statut utilisent la variante `error` prise en charge par le composant Badge. La variante `destructive` reste réservée aux composants Button qui la prennent en charge.
- La propriété facultative `canUseRewards` est déclarée dans les propriétés de `MerchantCustomers`, car elle contrôle l'affichage des actions de récompense.

## Vérification avant production

- Ces modifications sont enregistrées sur la branche de fonctionnalité, pas directement sur `main`.
- Aucun build local, test automatisé ou déploiement Vercel n'a été exécuté depuis cet environnement.
- Après publication de la branche, consulter le déploiement Preview Vercel et vérifier le nouveau journal de build.
- Ne pas promouvoir en production ni fusionner dans `main` avant que le build et les tests fonctionnels soient validés.
