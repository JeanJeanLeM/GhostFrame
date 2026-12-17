# Plan : une vraie boutique de paires d'images

Statut : proposition, rien n'est construit. Le jeu en production n'a pas de boutique.
La PR #10 (`cursor/image-shop-0a21`) reste un prototype d'écran : crédits gratuits, lots sans
images, compte par numéro non vérifié. Ce plan la remplace ; on peut en réutiliser le visuel.

## Objectif

Un joueur achète un **pack de paires** (par exemple « Tapis rouge », 15 paires à 4,99 €). Après paiement,
ces paires s'ajoutent à celles que le jeu tire, sur tous ses appareils. Sans achat, le jeu reste
complet et gratuit avec les 32 paires actuelles, sans compte.

## Principes

1. **Le jeu gratuit ne change pas.** Pas de compte pour jouer, pas d'écran bloquant, le
   pass-the-phone marche hors ligne comme aujourd'hui.
2. **On vend des packs, pas des crédits.** Une monnaie virtuelle ajoute du code, du support
   (soldes, remboursements partiels) et des obligations d'affichage, sans servir le jeu.
   Un pack = un prix en euros = un achat.
3. **Les images payantes ne sont jamais publiques.** Tout ce qui est dans `public/` se
   télécharge librement ; les packs vivent dans un stockage privé et ne sortent que par une URL
   signée de courte durée, après vérification de l'achat.
4. **Rien n'est simulé.** Paiement, compte et stockage sont de vrais services provisionnés,
   même en préproduction (mode test du fournisseur de paiement).

## Architecture

```
Navigateur (Vite, inchangé)          Vercel Functions (api/)              Services
───────────────────────────          ───────────────────────              ────────
Écran Boutique ──── connexion ─────▶ /api/auth/* (Better Auth)  ──────▶ Postgres + e-mail
      │
      ├─ GET /api/packs ───────────▶ catalogue + « possédé ? »    ──────▶ Postgres
      ├─ POST /api/checkout ───────▶ crée le panier (Storefront   ──────▶ Shopify
      │                                API), id joueur en attribut
      │        ◀── redirection vers le checkout Shopify
      │
      └─ GET /api/packs/:id/pairs ─▶ vérifie l'achat, renvoie le  ──────▶ Blob privé
               manifeste avec URLs signées (≈ 1 h)

Shopify ── webhook orders/paid ─────▶ POST /api/webhooks/payment
                                        vérifie la signature, écrit
                                        l'achat (idempotent)          ──────▶ Postgres
```

Le site reste un build Vite statique ; on ajoute un dossier `api/` à la racine, que Vercel
déploie en Functions Node.js (Fluid Compute). Pas de migration de framework.

### Fournisseurs (à provisionner via le Vercel Marketplace, CLI `vercel integration`)

| Besoin | Recommandé | Alternative | Note |
| --- | --- | --- | --- |
| Vente d'un catalogue de packs | **Shopify** (catégorie `commerce`), **retenu** : catalogue, paiement, TVA, factures | — | Décidé le 16/12/2026. Shopify gère la TVA européenne (OSS) et les factures. Les packs sont des produits numériques sans expédition ; l'achat est accordé par le webhook de commande payée. |
| Compte joueur | **Better Auth**, **retenu** : bibliothèque dans `api/`, comptes dans notre Postgres, plugin lien magique | Clerk (service hébergé) | Le site n'est pas en Next.js : Better Auth marche avec de simples fonctions et n'ajoute pas de service. Connexion par lien e-mail, sans mot de passe ni numéro. |
| E-mail du lien magique | Un fournisseur de la catégorie Messaging du Marketplace (ex. Resend) | — | Envoie le lien de connexion. |
| Achats et comptes | **Neon Postgres** (Marketplace) | Prisma Postgres si on adopte Prisma | Tables de Better Auth + table d'achats. |
| Images des packs | **Vercel Blob privé** | — | URLs signées côté serveur, rien en `public/`. |

Ordre imposé par le Marketplace : catégorie → `discover` → `vercel integration add` → `vercel env pull`,
**avant** d'écrire le code de la boutique, puisque le fournisseur commerce apporte lui-même
catalogue et paiement.

### Données

```sql
create table purchase (
  id            text primary key,          -- id de commande du fournisseur (idempotence)
  user_id       text not null,             -- id du fournisseur d'auth
  pack_id       text not null,
  amount_cents  integer not null,
  currency      text not null,
  status        text not null,             -- paid | refunded
  created_at    timestamptz not null default now()
);
create index on purchase (user_id);
```

Le catalogue (nom, prix, description) vit chez le fournisseur commerce. Le contenu d'un pack
vit dans Blob : `packs/<pack-id>/pairs.json` + images WebP, même format que
`public/playing-pairs/pairs.json` (champ `label` compris, il sert de « scène des Experts »).

### Côté jeu

- `pairs.ts` apprend à fusionner plusieurs catalogues : les 32 paires gratuites, puis celles
  des packs possédés. L'ordre de jeu et le compteur « parties déjà jouées » restent par catalogue.
- La config de partie gagne un choix « Paires : gratuites / Tapis rouge / … » (packs possédés seulement).
- Les manifestes de packs possédés sont mis en cache local (avec leurs images, préchargées
  au lancement d'une partie) pour que la partie elle-même reste jouable hors ligne.
- Une URL signée expirée se renouvelle par un nouvel appel à `/api/packs/:id/pairs`.

## Étapes

| # | Étape | Contenu | Fin quand |
| --- | --- | --- | --- |
| 0 | Décisions | Valider les questions ouvertes ci-dessous | Réponses écrites ici |
| 1 | Contenu | Produire le premier pack (15 paires, WebP 9:16). Les 4 thèmes de `design/archive/images-role-demo` (Concert pop, Match de foot, Tapis rouge, Keynote tech) sont une base. | Pack jouable en local |
| 2 | Provisionner | Lier le projet Vercel ; `vercel integration add shopify` (finir la connexion de la boutique Shopify dans le navigateur), puis auth, Postgres, Blob ; `vercel env pull` | Variables présentes en preview |
| 3 | Lecture seule | `GET /api/packs` + écran Boutique (catalogue, prix, « Acheter ») ; packs servis depuis Blob privé | Catalogue visible en preview |
| 4 | Achat | `POST /api/checkout` (panier Storefront avec l'id joueur en attribut), checkout Shopify, webhook `orders/paid` vérifié par HMAC et idempotent, page de retour | Achat en mode test enregistré |
| 5 | Dans le jeu | Fusion des catalogues dans `pairs.ts`, choix du pack dans la config, cache hors ligne | Partie complète avec un pack acheté |
| 6 | Légal | CGV, mentions, politique de confidentialité, renonciation au droit de rétractation pour le contenu numérique, factures | Pages en ligne, cases au paiement |
| 7 | Lancement | Mode live, test d'achat réel + remboursement, suivi des erreurs | Premier achat réel encaissé et remboursé |

Tests à chaque étape : unitaires (fusion des catalogues, vérification d'achat), webhook rejoué
deux fois sans double achat, URL d'un pack non possédé refusée (403), parcours complet dans
Chromium sur la preview.

## État du provisionnement

Vérifié le 17/12/2026 avec les outils Vercel (noms des variables seulement, aucune valeur lue).

| Service | État | Variables (Preview + Production sauf mention) |
| --- | --- | --- |
| Shopify | **Boutique « Ghost frame » (`ghost-frame.myshopify.com`) branchée le 17/12/2026** via le canal Headless « Ghost Frame Headless ». L'intégration Vercel Shopify (et sa boutique vide) est retirée. Catalogue : métachamps `ghostframe.pack_id` / `ghostframe.pair_count` (lecture Storefront), collection `ghostframe-packs`, produit « Pack test » (4,99 €, 15 paires, sans expédition). Vérifié : `/api/packs` le renvoie sur la preview de la PR #19. | `SHOPIFY_STORE_DOMAIN` (en clair), `SHOPIFY_STOREFRONT_ACCESS_TOKEN` (secret, jeton public Headless), Preview + Production |
| Blob privé | Créé le 16/12/2026 : store `ghostframe-packs`, accès privé, région cdg1 (Paris). **17/12/2026 : pack de test envoyé** dans `packs/pack-test/` (15 paires gratuites, 31 fichiers privés) avec `scripts/upload-pack.mjs`. | `BLOB_READ_WRITE_TOKEN` (aussi en Development). Vercel le signale comme « secret lisible » (type *encrypted*, pas *sensitive*) : à passer en *sensitive*. |
| Neon Postgres | **Connecté le 17/12/2026** (plan gratuit : 1 Go, 100 CU-heures/mois) | `DATABASE_URL` (poolée, pour les fonctions), `DATABASE_URL_UNPOOLED` (migrations), `POSTGRES_*`, `PG*`, `NEON_PROJECT_ID`. Neon a aussi ajouté des variables qu'on n'utilise pas : Neon Auth (`NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`, `VITE_NEON_AUTH_URL`), Data API, Realtime, AI Gateway, stockage S3 (`AWS_*`). |
| E-mail (Resend) | Connecté au projet le 17/12/2026 (plan gratuit : 3 000 e-mails/mois, 100/jour). **Envoi vérifié le 17/12/2026** : lien magique reçu et suivi sur la preview de la PR #21. | `RESEND_API_KEY`, `RESEND_EMAIL_DOMAIN` |
| Better Auth | 1.7.29 dans `api/` (PR #21) : lien magique 15 min (jeton haché), sessions 90 jours, tables `user`, `session`, `account`, `verification` créées dans Neon par `scripts/migrate-auth.mjs` au build Vercel (une erreur ne bloque jamais le build). **Connexion vérifiée de bout en bout le 17/12/2026.** | `BETTER_AUTH_SECRET` (sensible, une valeur Preview, une Production) |

Notes :
- Le site est un build Vite : seules les variables `VITE_*` arrivent dans le navigateur, et seulement si le
  code les lit. Les `NEXT_PUBLIC_*` n'y arrivent pas ; ce n'est pas gênant, car tous les appels Shopify
  passent par les fonctions `api/`. `VITE_NEON_AUTH_URL` ne sera pas lue si on garde Better Auth dans `api/`.
- Les variables Shopify et Neon ne ciblent pas l'environnement Development : pour tester en local, les
  ajouter à Development ou travailler sur une preview.
- Resend envoie depuis le domaine de `RESEND_EMAIL_DOMAIN` (adresse d'expédition prévue :
  `connexion@<domaine>`). Tant que ses enregistrements DNS ne sont pas vérifiés dans Resend, aucun
  lien magique ne part.
- **Neon Auth** est une version hébergée par Neon de Better Auth. Deux voies possibles : garder Better
  Auth dans `api/` (décision actuelle, contrôle total, envoi des liens par Resend), ou utiliser Neon Auth
  (moins de code, mais un service de plus à comprendre). À trancher avant l'étape auth.
- Le webhook `orders/paid` (étape 4) demande sa propre clé de signature : la créer dans
  Shopify (Paramètres → Notifications → Webhooks) et l'ajouter au projet sous
  `SHOPIFY_WEBHOOK_SECRET`.
- Blob privé : la doc Vercel propose `get()` côté fonction et des URL présignées (`presignUrl`,
  opération `get`) ; ce sont ces dernières qui serviront les images d'un pack possédé.

## Étape 3 : plan d'implémentation (proposé, pas validé)

But : le catalogue réel s'affiche dans un écran Boutique sur une preview, sans paiement.
La production ne change pas tant que la boutique est masquée.

1. **Socle `api/`.** Dossier `api/` à la racine (fonctions Node.js), `tsconfig.api.json` séparé
   (types Node, pas `vite/client`), vérifié par `npm run build`. Dans `vercel.json`, la réécriture
   `/(.*)` → `/index.html` devient `/((?!api/).*)` pour ne jamais masquer les fonctions.
   *Seule modification de configuration du jeu gratuit.*
2. **Client Shopify (`api/_lib/shopify.ts`).** Appels GraphQL Storefront avec
   `SHOPIFY_STORE_DOMAIN` et `SHOPIFY_STOREFRONT_ACCESS_TOKEN`. Les packs sont les produits d'une
   collection `ghostframe-packs` ; chaque produit porte un métachamp `ghostframe.pack_id`
   (= dossier `packs/<pack_id>/` dans Blob) et `ghostframe.pair_count`. Prix et devise viennent
   de Shopify, jamais du code.
3. **`GET /api/packs`.** Renvoie `[{ id, title, description, price, currency, pairCount, cover }]`.
   La couverture est l'image du produit Shopify (aperçu public, une seule image, pas une paire).
   Cache CDN court (`s-maxage=300, stale-while-revalidate`). Champ `owned` absent tant que
   l'auth n'existe pas : il arrive avec l'étape auth.
4. **`GET /api/packs/:id/pairs`.** Créé dès maintenant, mais répond `401` sans session et `403` sans
   achat : on teste le refus avant d'avoir un achat. La branche « possédé » lit
   `packs/<id>/pairs.json` dans Blob et renvoie le manifeste avec des URL présignées d'environ 1 h.
5. **Écran Boutique.** Bouton « Boutique » sur l'écran d'accueil, affiché seulement si
   `VITE_SHOP_ENABLED=1` (Preview uniquement). Liste des packs (couverture, nom, nombre de paires,
   prix en euros), bouton « Acheter » désactivé (« bientôt »). Hors ligne ou API en erreur : message
   simple, le jeu reste jouable. On peut reprendre le visuel de la PR #10, pas son code de crédits.
6. **Contenu de test.** Un produit « pack test » en brouillon publié sur le canal Storefront de la
   boutique de développement, et un vrai `pairs.json` + images dans `packs/test/` (paires
   existantes, non vendues), téléversé par un script `scripts/upload-pack.ts`.
7. **Tests.** Vitest : client Shopify (réponse GraphQL simulée → catalogue), handler `/api/packs`
   (erreur Shopify → 502), `/api/packs/:id/pairs` (401/403). Puis contrôle dans Chromium sur la preview.

Avancement (17/12/2026) : 3a, 3b et 3c sont dans la PR #19, non fusionnée. `/api/packs` renvoie le Pack test sur la preview ; `/api/packs/:id/pairs` répond 401 tant que les comptes n'existent pas. L'étape 3 bis (comptes) est dans la PR #21, empilée sur la #19, et la connexion est vérifiée. Reste l'étape 4 (achat). **Avant la mise en ligne** : séparer la base Neon des previews (branche Neon dédiée), car Preview et Production partagent aujourd'hui la même base. La signature réelle des URL Blob sera vérifiée de bout en bout à l'étape 4.
Un environnement cloud personnel « GhostFrame » (accès réseau à `vercel.com`) sert aux envois vers le Blob.

## Risques

- **Droits à l'image.** Les archives (`design/archive/images-v1`, `images-v2`) montrent des
  personnalités vivantes (responsables politiques, sportifs, chefs d'entreprise) dans des
  situations inventées. Les vendre expose à des réclamations : aucun pack payant avec des
  personnes réelles vivantes.
- **Droit de rétractation.** Pour du contenu numérique livré immédiatement, il faut l'accord
  exprès du client et sa renonciation, sinon il peut se rétracter pendant 14 jours.
- **TVA.** Vente à des particuliers dans l'UE : TVA du pays de l'acheteur. Le fournisseur
  commerce le gère : activer la collecte de TVA UE dans les réglages Shopify.
- **Partage de compte.** Un compte peut être utilisé sur plusieurs téléphones : c'est voulu
  (soirée chez un ami), on n'ajoute pas de limite d'appareils au lancement.

## Décisions du 17/12/2026 (après-midi)

- **Vitrine avant paiement.** Shopify est mis de côté pour l'instant (PR #23 en pause, non fusionnée).
  La boutique devient une vitrine de packs « Bientôt » : un aperçu par pack (visuel neutre en attendant
  les images), filtres par **style** (Photo réaliste, Peinture, Illustration / BD, Rétro / vintage) et par
  **humour** (Politique française, Histoire de France, Situation incongrue, Texture modifiée), et un
  **vote par compte** pour classer les packs à produire en premier. PR #24, empilée sur la #21.
- **Politique française** : personnages inventés uniquement (le président, la ministre…), jamais de
  personnalité réelle, conformément à `droit-image-personnalites.md`.
- **Pas de crédits** : redemandé puis écarté le 17/12/2026. La vente se fera pack par pack, en euros
  (4,99 € pour 15 paires). Le moyen de paiement reste à rechoisir quand la vente reviendra.

## Questions ouvertes

1. ~~Shopify ou Stripe Checkout ?~~ **Shopify** (décidé le 16/12/2026).
2. ~~Prix d'un pack et nombre de paires ?~~ **4,99 € TTC pour 15 paires** (décidé le 17/12/2026 ;
   environ 3,83 € restent par vente en France). Répartition calculée le 17/12/2026
   (TVA française 20 %, Shopify Payments plan Basic 1,5 % + 0,25 € par paiement par carte
   européenne standard, d'après des sources tierces à confirmer sur la page tarifs de Shopify) :

   | Prix TTC | TVA (20 %) | Frais Shopify Payments | Reste pour vous | Part des frais |
   | --- | --- | --- | --- | --- |
   | 1,99 € | 0,33 € | 0,28 € | **1,38 €** | 14 % |
   | 2,99 € | 0,50 € | 0,29 € | **2,20 €** | 10 % |
   | 4,99 € | 0,83 € | 0,32 € | **3,83 €** | 7 % |

   À cela s'ajoute l'abonnement Shopify (Basic : environ 36 €/mois sans engagement, 27 €/mois
   à l'année), indépendant du nombre de ventes : il faut environ 16 ventes à 2,99 € par mois
   pour le couvrir. Avec une carte hors UE ou Amex (2,7 % + 0,25 €), le reste baisse de 2 à 6
   centimes. La TVA est celle du pays de l'acheteur (20 % en France, 21 % en Belgique) ; le
   reste est avant impôt sur le revenu ou sur les sociétés.
3. ~~Un pack « tout inclus » ou un abonnement ?~~ **Packs à l'unité** au lancement (décidé le 17/12/2026).
4. Images : **IA** (décidé le 17/12/2026). Pour les personnes réelles, la position de
   l'utilisateur est : personnalités réelles en caricature, en évitant les scènes qui leur
   nuisent (exemple jugé risqué : Nicolas Sarkozy avec de la farine sur le nez).
   **Désaccord avec la note `droit-image-personnalites.md`**, qui conclut que la caricature
   ne couvre pas l'exploitation commerciale de la ressemblance (Cass. 1re civ., 13 janv. 1998,
   n° 95-13.694 : vente d'épinglettes caricaturales). **Point bloquant avant l'étape 7** :
   aucun pack payant avec une personne réelle n'est mis en vente sans l'avis écrit d'un avocat.
   Les étapes 3 à 6 n'en dépendent pas, et le pack de test ne montre aucune personne réelle.
5. ~~Une app mobile est-elle prévue ?~~ **Web seulement** (décidé le 17/12/2026).
6. Que faire de la PR #10 : la fermer, ou en garder l'écran comme base visuelle de l'étape 3 ?
7. Better Auth dans `api/` (décision actuelle) ou Neon Auth ?
