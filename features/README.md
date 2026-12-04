# Organisation des features

Chaque module métier expose son contrat public depuis `index.ts`. Au fur et à mesure de son implémentation, il peut accueillir :

- `components/` : UI spécifique au domaine ;
- `actions/` : mutations serveur ;
- `schemas/` : validations Zod ;
- `services/` : orchestration métier côté serveur ;
- `hooks/` : hooks React spécifiques ;
- `tests/` : tests unitaires et d'intégration.

Les pages dans `app/[locale]` restent des adaptateurs de routage : elles valident les paramètres, puis appellent les composants exportés par la feature. Une feature ne doit pas importer les fichiers internes d'une autre feature.

Les types ci-dessous sont les contrats initiaux du MVP, dérivés du cahier des charges. Ils ne remplacent pas les validations serveur ni les contraintes PostgreSQL/RLS.
