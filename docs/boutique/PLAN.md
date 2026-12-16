# Plan : une vraie boutique de paires d'images

Statut : proposition, rien n'est construit. Le jeu en production n'a pas de boutique.
La PR #10 (`cursor/image-shop-0a21`) reste un prototype d'écran : crédits gratuits, lots sans
images, compte par numéro non vérifié. Ce plan la remplace ; on peut en réutiliser le visuel.

## Objectif

Un joueur achète un **pack de paires** (par exemple « Tapis rouge », 8 paires). Après paiement,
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
| 1 | Contenu | Produire le premier pack (8 à 12 paires, WebP 9:16). Les 4 thèmes de `design/archive/images-role-demo` (Concert pop, Match de foot, Tapis rouge, Keynote tech) sont une base. | Pack jouable en local |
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

| Service | État | Variables (Preview + Production) |
| --- | --- | --- |
| Shopify | Connecté le 16/12/2026 (boutique de développement, intégration Marketplace sur l'équipe Charles' projects) | `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_STOREFRONT_ACCESS_TOKEN`, `NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN`, `NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN`, `NEXT_PUBLIC_SHOPIFY_SHOP_ID` |
| Blob privé | Créé le 16/12/2026 : store `ghostframe-packs`, accès privé, région cdg1 (Paris) | `BLOB_READ_WRITE_TOKEN` (aussi en Development) |
| Neon Postgres | À connecter depuis le Marketplace | (`DATABASE_URL` attendu) |
| E-mail (Messaging) | À connecter depuis le Marketplace | (clé d'API attendue) |
| Better Auth | Pas un service : à configurer dans le code à l'étape 3 | `BETTER_AUTH_SECRET` à générer, `BETTER_AUTH_URL` en Production |

Notes :
- Le site est un build Vite : seules les variables `VITE_*` arrivent dans le navigateur. Les
  variables `NEXT_PUBLIC_*` n'y seront pas ; ce n'est pas gênant, car tous les appels Shopify
  passent par les fonctions `api/`, qui lisent `SHOPIFY_STORE_DOMAIN` et
  `SHOPIFY_STOREFRONT_ACCESS_TOKEN`.
- Les variables ne ciblent pas l'environnement Development : pour tester en local, les ajouter
  à Development ou utiliser une preview.
- Le webhook `orders/paid` (étape 4) demande sa propre clé de signature : la créer dans
  Shopify (Paramètres → Notifications → Webhooks) et l'ajouter au projet sous
  `SHOPIFY_WEBHOOK_SECRET`.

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

## Questions ouvertes

1. ~~Shopify ou Stripe Checkout ?~~ **Shopify** (décidé le 16/12/2026).
2. Prix d'un pack (2,99 € ? 4,99 €) et nombre de paires par pack ?
3. Un pack « tout inclus » ou un abonnement ?
4. Qui produit les images des packs, et avec quels droits ?
5. Une app mobile est-elle prévue ? (Les stores imposent leurs achats intégrés pour du contenu
   numérique ; ce plan vise le site web.)
6. Que faire de la PR #10 : la fermer, ou en garder l'écran comme base visuelle de l'étape 3 ?
