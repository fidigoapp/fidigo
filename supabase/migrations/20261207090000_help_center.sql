begin;

create extension if not exists pgcrypto;

create table if not exists public.help_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_fr text not null,
  title_ar text,
  description_fr text,
  description_ar text,
  position integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint help_categories_slug_check check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint help_categories_title_fr_check check (length(trim(title_fr)) between 2 and 120)
);

create table if not exists public.help_articles (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.help_categories(id) on delete restrict,
  slug text not null unique,
  title_fr text not null,
  title_ar text,
  summary_fr text not null default '',
  summary_ar text,
  content_fr text not null,
  content_ar text,
  tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'published')),
  position integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint help_articles_slug_check check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint help_articles_title_fr_check check (length(trim(title_fr)) between 3 and 180),
  constraint help_articles_summary_fr_check check (length(summary_fr) <= 500),
  constraint help_articles_content_fr_check check (length(trim(content_fr)) between 10 and 30000)
);

create index if not exists help_articles_published_category_position_idx
  on public.help_articles (category_id, position, updated_at desc)
  where status = 'published';
create index if not exists help_articles_search_fr_idx
  on public.help_articles using gin (to_tsvector('simple', coalesce(title_fr, '') || ' ' || coalesce(summary_fr, '') || ' ' || coalesce(content_fr, '')));
create index if not exists help_articles_tags_idx on public.help_articles using gin (tags);

create or replace function public.is_fidigo_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.platform_admins admin
     where admin.user_id = auth.uid()
       and admin.is_active = true
  );
$$;

revoke all on function public.is_fidigo_platform_admin() from public, anon;
grant execute on function public.is_fidigo_platform_admin() to authenticated;

alter table public.help_categories enable row level security;
alter table public.help_articles enable row level security;

drop policy if exists "help_categories_read_for_merchants" on public.help_categories;
create policy "help_categories_read_for_merchants"
  on public.help_categories for select to authenticated
  using (
    is_active = true
    and (
      public.is_fidigo_platform_admin()
      or exists (
        select 1
          from public.tenant_members membership
          join public.tenants tenant on tenant.id = membership.tenant_id
         where membership.user_id = auth.uid()
           and membership.status = 'active'
           and tenant.status = 'active'
      )
    )
  );

drop policy if exists "help_categories_admin_manage" on public.help_categories;
create policy "help_categories_admin_manage"
  on public.help_categories for all to authenticated
  using (public.is_fidigo_platform_admin())
  with check (public.is_fidigo_platform_admin());

drop policy if exists "help_articles_read_published_for_merchants" on public.help_articles;
create policy "help_articles_read_published_for_merchants"
  on public.help_articles for select to authenticated
  using (
    status = 'published'
    and (
      public.is_fidigo_platform_admin()
      or exists (
        select 1
          from public.tenant_members membership
          join public.tenants tenant on tenant.id = membership.tenant_id
         where membership.user_id = auth.uid()
           and membership.status = 'active'
           and tenant.status = 'active'
      )
    )
    and exists (
      select 1 from public.help_categories category
       where category.id = help_articles.category_id
         and category.is_active = true
    )
  );

drop policy if exists "help_articles_admin_manage" on public.help_articles;
create policy "help_articles_admin_manage"
  on public.help_articles for all to authenticated
  using (public.is_fidigo_platform_admin())
  with check (public.is_fidigo_platform_admin());

revoke all on public.help_categories, public.help_articles from public, anon;
grant select, insert, update, delete on public.help_categories, public.help_articles to authenticated;

insert into public.help_categories (slug, title_fr, title_ar, description_fr, description_ar, position)
values
 ('bien-demarrer', 'Bien démarrer', 'البداية', 'Les premiers repères pour prendre en main Fidigo.', 'خطوات أولى باش تتعرّف على فيديقو.', 10),
 ('programmes', 'Programmes de fidélité', 'برامج الوفاء', 'Créer et faire évoluer vos programmes à points ou à tampons.', 'إنشاء وتطوير برامج النقاط والطوابع.', 20),
 ('clients-cartes', 'Clients et cartes', 'الحرفاء والبطاقات', 'Gérer les fiches clients et leurs cartes digitales.', 'إدارة الحرفاء وبطاقاتهم الرقمية.', 30),
 ('qr-scanner', 'QR code et scanner', 'رمز QR والماسح', 'Inscription par QR et opérations depuis le scanner.', 'التسجيل برمز QR واستعمال الماسح.', 40),
 ('recompenses', 'Récompenses', 'المكافآت', 'Créer et utiliser les avantages de fidélité.', 'إنشاء واستعمال مكافآت الوفاء.', 50),
 ('personnalisation', 'Personnalisation', 'التخصيص', 'Adapter la carte et le formulaire à votre commerce.', 'تخصيص البطاقة واستمارة التسجيل.', 60),
 ('campagnes', 'Campagnes et notifications', 'الحملات والإشعارات', 'Préparer des campagnes Web Push et réutiliser des segments.', 'إعداد حملات الإشعارات وإعادة استعمال الشرائح.', 70),
 ('historique-offre', 'Historique et abonnement', 'السجل والاشتراك', 'Consulter les opérations et comprendre les limites de votre offre.', 'متابعة العمليات وفهم حدود الاشتراك.', 80),
 ('faq', 'Questions fréquentes', 'أسئلة متكرّرة', 'Les réponses rapides aux questions les plus courantes.', 'إجابات سريعة على أكثر الأسئلة تكراراً.', 90)
on conflict (slug) do update set
 title_fr = excluded.title_fr,
 title_ar = excluded.title_ar,
 description_fr = excluded.description_fr,
 description_ar = excluded.description_ar,
 position = excluded.position,
 updated_at = now();

with category_map as (
  select id, slug from public.help_categories
), seed(slug, category_slug, title_fr, title_ar, summary_fr, content_fr, tags, position) as (
 values
 ('decouvrir-espace-commercant','bien-demarrer','Découvrir votre espace commerçant','التعرّف على فضاء التاجر','Retrouvez les principales fonctions de Fidigo et comprenez où gérer votre programme, vos clients et vos opérations.','Votre espace commerçant regroupe les outils de gestion de votre fidélité.\n\n- **Vue d’ensemble :** consultez les indicateurs et l’activité de votre commerce.\n- **Clients :** recherchez les fiches et les cartes.\n- **Scanner QR :** identifiez une carte et enregistrez une opération.\n- **Programme :** gérez vos programmes à points ou à tampons.\n- **Récompenses :** définissez les avantages proposés.\n- **Historique :** retrouvez les opérations.\n- **Campagnes :** préparez des notifications Web Push si cette fonction est incluse.\n- **Paramètres :** gérez les réglages disponibles.\n\nLes rubriques visibles dépendent de l’offre attribuée à votre commerce. Si une rubrique manque, contactez l’administrateur Fidigo.',array['espace commerçant','navigation','démarrage'],10),
 ('comprendre-cartes-digitales','bien-demarrer','Comprendre les cartes digitales Fidigo','فهم بطاقات فيديقو الرقمية','Découvrez comment vos clients accèdent à leur carte sans installer une application native.','Chaque client dispose d’une carte digitale accessible par un lien web privé. Elle affiche l’identité du commerce, le programme, un QR code personnel, le solde ou la progression et les récompenses disponibles.\n\n1. Le client rejoint le programme avec le QR d’inscription ou est ajouté par le commerçant.\n2. Il ouvre le lien de sa carte sur son téléphone.\n3. Il présente son QR code au commerce.\n4. Le commerçant scanne ce QR et enregistre l’opération.\n\n**Important :** le lien de carte donne accès à la carte. Le client doit le conserver et éviter de le partager. La carte Fidigo est une page web, pas une carte Apple Wallet ou Google Wallet.',array['carte digitale','client','QR'],20),
 ('creer-premier-programme','programmes','Créer votre premier programme de fidélité','إنشاء أول برنامج وفاء','Configurez le nom de votre programme et choisissez entre les points et les tampons.','1. Ouvrez **Programme**.\n2. Choisissez de créer un programme.\n3. Donnez-lui un nom compréhensible.\n4. Choisissez **Points** ou **Tampons**.\n5. Renseignez les paramètres demandés.\n6. Enregistrez et vérifiez le récapitulatif.\n\n**Points :** le commerçant saisit le nombre de points à attribuer lors de chaque opération.\n\n**Tampons :** la règle prévue est un tampon par visite.\n\nLe nombre de programmes et les fonctions disponibles dépendent de l’offre commerciale.',array['programme','points','tampons','création'],10),
 ('versions-et-regles-programme','programmes','Comprendre les versions et les changements de règles','فهم نسخ البرنامج وتغيير القواعد','Découvrez pourquoi les règles peuvent être verrouillées après les premières inscriptions.','Tant qu’aucun client n’utilise le programme, ses paramètres peuvent être ajustés selon les contrôles de l’application. Dès que des clients participent, les règles principales sont protégées pour éviter de modifier rétroactivement leur fidélité.\n\nPour changer les règles d’un programme déjà utilisé :\n1. Ouvrez **Programme**.\n2. Sélectionnez le programme concerné.\n3. Choisissez la création d’une nouvelle version si elle est proposée.\n4. Définissez les nouvelles règles et vérifiez-les avant confirmation.\n\nLes clients déjà inscrits restent associés à leur version pendant la période de transition. Il n’y a pas de transfert automatique de solde vers la nouvelle version.',array['version','règles','transition'],20),
 ('pause-fermeture-programme','programmes','Mettre un programme en pause ou organiser sa fermeture','إيقاف البرنامج أو غلقه','Comprenez les différences entre un programme actif, en pause, en transition ou fermé.','- **Actif :** le programme peut accueillir les inscriptions et recevoir des opérations selon ses règles.\n- **En pause :** il ne doit plus être utilisé pour de nouvelles opérations.\n- **En transition :** les clients déjà inscrits peuvent continuer pendant la période indiquée, mais le programme n’accueille plus de nouveaux membres.\n- **Fermé ou archivé :** le programme n’est plus un programme courant.\n\nAvant une fermeture, vérifiez les clients concernés et communiquez-leur les changements. Fidigo ne transfère pas automatiquement les soldes vers un autre programme.',array['pause','fermeture','transition'],30),
 ('ajouter-client-manuellement','clients-cartes','Ajouter un client manuellement','إضافة حريف يدوياً','Créez une fiche client lorsque la personne ne s’inscrit pas elle-même.','1. Ouvrez **Clients**.\n2. Choisissez l’action d’ajout si elle est incluse dans votre offre.\n3. Renseignez le nom et le téléphone.\n4. Complétez les champs facultatifs affichés, comme l’e-mail ou la date de naissance.\n5. Sélectionnez le ou les programmes concernés si plusieurs sont disponibles.\n6. Validez.\n\nVérifiez le numéro de téléphone afin d’éviter les doublons. Les quotas et le droit d’ajout manuel dépendent de votre offre.',array['client','ajout manuel','téléphone'],10),
 ('rechercher-client-carte','clients-cartes','Retrouver un client et consulter sa carte','البحث عن حريف ومشاهدة بطاقته','Recherchez une fiche et vérifiez ses programmes, ses soldes et l’état de ses cartes.','1. Ouvrez **Clients**.\n2. Recherchez par nom ou numéro de téléphone.\n3. Ouvrez la fiche du client.\n4. Consultez ses cartes et programmes.\n5. Vérifiez le solde, la progression, les récompenses et l’état de la carte.\n\nUn client peut participer à plusieurs programmes du même commerce. Chaque programme conserve son propre solde et ses propres règles.',array['recherche','fiche client','carte'],20),
 ('bloquer-debloquer-carte','clients-cartes','Bloquer ou débloquer une carte client','تعطيل أو إعادة تفعيل بطاقة حريف','Empêchez temporairement l’utilisation d’une carte ou réactivez-la.','1. Ouvrez **Clients** et recherchez la personne.\n2. Ouvrez sa fiche.\n3. Repérez la carte concernée.\n4. Utilisez l’action de blocage ou de déblocage.\n5. Vérifiez le nouvel état affiché.\n\nLe blocage d’une carte ne supprime pas le profil client.',array['blocage','carte','sécurité'],30),
 ('qr-inscription','qr-scanner','Afficher et partager le QR code d’inscription','عرض ومشاركة رمز التسجيل','Permettez aux clients de rejoindre votre programme en scannant le QR de votre commerce.','1. Vérifiez que l’inscription par QR est incluse dans votre offre.\n2. Activez l’inscription dans les paramètres si l’option est disponible.\n3. Vérifiez qu’au moins un programme actif accepte les nouveaux membres.\n4. Utilisez le raccourci **QR inscription** dans la barre supérieure.\n5. Affichez ou imprimez le QR code.\n6. Le client scanne le code et suit le formulaire.\n\nSi le QR n’apparaît pas, vérifiez le droit d’inscription de votre offre, le réglage d’inscription, le statut du commerce et les programmes actifs.',array['QR inscription','inscription','formulaire'],10),
 ('scanner-ajouter-points-tampon','qr-scanner','Scanner une carte et ajouter des points ou un tampon','مسح البطاقة وإضافة نقاط أو ختم','Enregistrez une opération à partir du QR personnel du client.','1. Ouvrez le raccourci **Scanner** dans la barre supérieure ou la rubrique **Scanner QR**.\n2. Autorisez l’accès à la caméra.\n3. Placez le QR de la carte dans le cadre.\n4. Vérifiez le client et les programmes proposés.\n5. Sélectionnez le bon programme.\n6. Pour les points, saisissez la quantité à créditer ; pour les tampons, enregistrez le tampon prévu.\n7. Confirmez et vérifiez le résultat.\n\nSi la caméra ne fonctionne pas, vérifiez l’autorisation du navigateur et l’utilisation de HTTPS. Utilisez la saisie manuelle si elle est proposée. Les soldes des programmes sont indépendants.',array['scanner','caméra','points','tampons'],20),
 ('creer-recompense','recompenses','Créer et gérer une récompense','إنشاء وإدارة مكافأة','Définissez l’avantage qu’un client peut obtenir avec ses points ou ses tampons.','1. Ouvrez **Récompenses**.\n2. Choisissez l’action de création.\n3. Saisissez le nom et une description claire.\n4. Indiquez le coût requis selon le mode du programme.\n5. Enregistrez et vérifiez que la récompense est active.\n\nVous pouvez modifier une récompense et activer ou désactiver sa disponibilité. Certaines suppressions peuvent être limitées pour préserver l’historique.',array['récompense','création','avantage'],10),
 ('utiliser-recompense','recompenses','Utiliser une récompense pour un client','استعمال مكافأة لحريف','Vérifiez l’éligibilité du client et enregistrez l’utilisation de son avantage.','1. Retrouvez le client depuis **Clients** ou le scanner.\n2. Vérifiez la carte et le programme.\n3. Consultez les récompenses disponibles.\n4. Sélectionnez la récompense demandée.\n5. Vérifiez le coût et confirmez l’utilisation.\n6. Contrôlez le nouveau solde et l’historique.\n\nNe confirmez l’utilisation qu’après avoir remis l’avantage au client.',array['utilisation','échange','récompense'],20),
 ('personnaliser-carte-inscription','personnalisation','Personnaliser votre carte et le formulaire d’inscription','تخصيص البطاقة واستمارة التسجيل','Adaptez l’apparence de la carte et les informations du formulaire selon votre offre.','1. Ouvrez **Paramètres** puis la rubrique de personnalisation ou d’inscription.\n2. Selon vos droits, ajoutez le logo et ajustez les couleurs.\n3. Consultez l’aperçu.\n4. Ouvrez la partie formulaire si elle est incluse dans votre offre.\n5. Activez ou désactivez l’inscription.\n6. Enregistrez et vérifiez le résultat sur la page publique.\n\nUtilisez un logo net, de préférence carré, et vérifiez le contraste. Les options disponibles dépendent de votre offre.',array['logo','couleurs','personnalisation','inscription'],10),
 ('installer-carte-ecran-accueil','personnalisation','Installer la carte sur l’écran d’accueil du téléphone','إضافة البطاقة للشاشة الرئيسية','Créez un raccourci vers la carte digitale sur le téléphone du client.','Le client ouvre le lien privé de sa carte dans le navigateur du téléphone.\n\n- **iPhone :** ouvrez la carte dans Safari, utilisez le menu de partage puis choisissez **Sur l’écran d’accueil** ou **Ajouter à l’écran d’accueil**.\n- **Android :** ouvrez la carte dans un navigateur compatible puis utilisez l’option d’installation ou d’ajout à l’écran d’accueil lorsqu’elle est proposée.\n\nLe raccourci ouvre la carte web. Ce n’est pas une carte Apple Wallet ou Google Wallet. Les options varient selon le téléphone et le navigateur.',array['iPhone','Android','PWA','installation'],20),
 ('comprendre-web-push','campagnes','Comprendre les notifications Web Push','فهم إشعارات الويب','Découvrez comment les clients peuvent accepter les notifications de votre commerce.','Les notifications Web Push sont facultatives. Un client doit accepter les notifications depuis son navigateur et son appareil. Seuls les clients disposant d’un abonnement actif peuvent recevoir une campagne.\n\nLa disponibilité dépend de votre offre. Le fonctionnement réel nécessite aussi la configuration technique de Fidigo : clés VAPID, fonction d’envoi déployée et mécanisme de planification pour les campagnes programmées.\n\nLes notifications ne sont pas des SMS. Leur réception dépend des autorisations du navigateur, des réglages de l’appareil et de la connexion.',array['Web Push','notifications','abonnement'],10),
 ('creer-envoyer-campagne','campagnes','Créer et envoyer une campagne','إنشاء وإرسال حملة','Préparez un message et choisissez les clients abonnés qui doivent le recevoir.','1. Ouvrez **Campagnes**.\n2. Créez une campagne.\n3. Renseignez un titre et un message clairs.\n4. Définissez l’audience avec les filtres proposés : programmes, clients sélectionnés, inactivité, solde de points ou anniversaire.\n5. Vérifiez le ciblage et la date d’envoi si vous programmez la campagne.\n6. Enregistrez le brouillon ou lancez l’envoi.\n7. Consultez le statut et les résultats de livraison.\n\nLes filtres sont combinés : le client doit satisfaire les critères appliqués. La cible concerne les clients ayant accepté les notifications Web Push. Une notification livrée n’est pas nécessairement ouverte ou lue.',array['campagne','audience','envoi'],20),
 ('enregistrer-segment-clients','campagnes','Enregistrer et réutiliser un segment','حفظ وإعادة استعمال شريحة حرفاء','Sauvegardez des critères d’audience pour les réutiliser.','1. Dans le formulaire de campagne, configurez les filtres de ciblage.\n2. Vérifiez que les critères correspondent à votre objectif.\n3. Utilisez l’action d’enregistrement du segment.\n4. Donnez un nom facile à reconnaître.\n5. Lors d’une prochaine campagne, sélectionnez ce segment.\n\nUn segment mémorise les critères, pas une liste figée de clients. Les clients et leurs abonnements peuvent évoluer.',array['segment','ciblage','audience'],30),
 ('archiver-campagne','campagnes','Archiver une campagne terminée','أرشفة حملة مكتملة','Retirez une ancienne campagne de la liste courante sans effacer son historique.','1. Ouvrez **Campagnes**.\n2. Repérez une campagne terminée ou dans un statut autorisé.\n3. Utilisez l’action d’archivage.\n4. Consultez les campagnes archivées pour la retrouver.\n5. Utilisez la restauration pour la remettre dans la liste courante.\n\nL’archivage est réversible. Il ne s’agit pas d’une suppression définitive et il ne doit pas servir à interrompre une campagne en cours d’envoi.',array['archive','campagne','restauration'],40),
 ('consulter-historique','historique-offre','Consulter l’historique des opérations','متابعة سجل العمليات','Retrouvez les points et tampons attribués, les récompenses utilisées et les opérations liées aux clients.','1. Ouvrez **Historique**.\n2. Recherchez un client par nom ou téléphone.\n3. Filtrez par type et par période si nécessaire.\n4. Consultez la date, le client et les informations disponibles.\n\nEn cas d’opération inattendue, notez la date et les informations affichées avant de contacter le support.',array['historique','transactions','opérations'],10),
 ('comprendre-offre-limites','historique-offre','Comprendre votre offre et vos limites d’utilisation','فهم العرض وحدود الاستعمال','Consultez les fonctions et les quotas associés à l’abonnement de votre commerce.','Votre offre détermine les fonctionnalités accessibles et peut fixer des limites, notamment le nombre de programmes et le nombre de clients.\n\n- Une fonctionnalité absente du menu peut ne pas être incluse dans votre offre.\n- Un quota atteint peut empêcher la création de nouveaux éléments.\n- La désactivation d’un programme ne libère pas nécessairement un quota.\n- Les limites contractuelles applicables sont celles enregistrées lors de l’affectation de l’offre.\n\nPour demander une évolution, contactez l’administrateur Fidigo avec le nom de votre commerce et décrivez votre besoin.',array['offre','abonnement','quota','limite'],20),
 ('faq-application','faq','Le client doit-il télécharger une application ?','هل يلزم الحريف يحمّل تطبيق؟','Non. Le client utilise sa carte depuis un navigateur web.','Non. Le client ouvre sa carte depuis un navigateur web. Il peut éventuellement ajouter un raccourci à l’écran d’accueil de son téléphone.',array['FAQ','application','carte'],10),
 ('faq-plusieurs-programmes','faq','Un client peut-il avoir plusieurs programmes ?','ينجم الحريف يكون في أكثر من برنامج؟','Oui. Un client peut rejoindre plusieurs programmes d’un même commerce.','Oui. Un client peut rejoindre plusieurs programmes d’un même commerce. Chaque programme conserve sa propre carte et son propre solde.',array['FAQ','multi-programmes'],20),
 ('faq-deux-programmes-achat','faq','Puis-je créditer le même achat sur deux programmes ?','نجم نزيد نفس الشراء في زوز برامج؟','Oui, chaque programme nécessite une opération distincte.','Oui, mais chaque programme doit faire l’objet d’une opération distincte. Vérifiez le programme sélectionné à chaque fois.',array['FAQ','achat','crédit'],30),
 ('faq-qr-absent','faq','Pourquoi le QR d’inscription n’est-il pas visible ?','علاش رمز التسجيل موش ظاهر؟','Vérifiez l’offre, le réglage d’inscription, le statut du commerce et les programmes actifs.','Vérifiez que l’inscription QR est comprise dans votre offre, que le réglage d’inscription est activé, que le commerce est actif et qu’au moins un programme actif accepte les nouveaux membres.',array['FAQ','QR','inscription'],40),
 ('faq-scanner-camera','faq','Pourquoi le scanner ne démarre-t-il pas ?','علاش الماسح ما يخدمش؟','Vérifiez l’autorisation de caméra et utilisez une connexion HTTPS.','Vérifiez l’autorisation de caméra du navigateur, utilisez une connexion HTTPS et essayez la saisie manuelle si elle est disponible.',array['FAQ','scanner','caméra'],50),
 ('faq-notifications-sms','faq','Les notifications sont-elles des SMS ?','الإشعارات هاذي SMS؟','Non. Ce sont des notifications Web Push autorisées par le client.','Non. Ce sont des notifications Web Push envoyées aux clients qui les ont autorisées sur leur appareil.',array['FAQ','SMS','Web Push'],60),
 ('faq-wallet','faq','Puis-je utiliser Apple Wallet ou Google Wallet ?','نجم نستعمل Apple Wallet ولا Google Wallet؟','La carte actuelle est une carte web avec un raccourci possible sur l’écran d’accueil.','La carte Fidigo actuelle est une carte digitale web avec un raccourci possible sur l’écran d’accueil. L’intégration Apple Wallet et Google Wallet n’est pas incluse dans le fonctionnement décrit ici.',array['FAQ','Apple Wallet','Google Wallet'],70)
)
insert into public.help_articles (
 category_id, slug, title_fr, title_ar, summary_fr, summary_ar, content_fr, content_ar, tags, status, position, published_at
)
select category_map.id, seed.slug, seed.title_fr, null::text, seed.summary_fr, null::text, seed.content_fr, null::text, seed.tags, 'published', seed.position, now()
from seed
join category_map on category_map.slug = seed.category_slug
on conflict (slug) do update set
 category_id = excluded.category_id,
 title_fr = excluded.title_fr,
 title_ar = null,
 summary_fr = excluded.summary_fr,
 summary_ar = null,
 content_fr = excluded.content_fr,
 content_ar = null,
 tags = excluded.tags,
 status = 'published',
 position = excluded.position,
 published_at = coalesce(public.help_articles.published_at, now()),
 updated_at = now();

commit;
