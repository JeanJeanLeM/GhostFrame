# Ghost Frame

Jeu de déduction et de bluff qui se joue sur un seul téléphone, passé de main en main.
Chaque joueur reçoit une photo en secret : les **Experts** ont la vraie scène, les **Novices**
une scène proche, le **Fantôme** n'a rien. Chacun décrit sa photo sans la montrer, puis la
table vote pour éliminer un joueur. Règles complètes : [`rules.md`](rules.md).

Site public : https://ghostframe-mocha.vercel.app (Vercel, équipe Charles' projects).
La branche `main` est la production ; chaque pull request reçoit une preview.

## Démarrer

```bash
npm install
```

```bash
npm run dev
```

Le jeu tourne sur http://localhost:3000. Aucun fichier `.env`, aucune base de données.

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur de développement (port 3000) |
| `npm run build` | Vérification TypeScript puis build Vite dans `dist/` |
| `npm run preview` | Sert le build de production |
| `npm test` | Tests Vitest (jsdom) |

## Organisation

```
src/
├── main.ts                 # Point d'entrée
├── style.css               # Tailwind + styles globaux
├── components/App.ts       # Boucle du jeu : session, rendu, retour par swipe
├── core/errorHandler.ts    # Notifications d'erreur
├── types/                  # Types partagés
├── games/ghost-frame/
│   ├── game.config.ts      # Bornes du nombre de joueurs
│   ├── game.state.ts       # État, actions, répartition des rôles, validation
│   ├── game.logic.ts       # Transitions, conditions de victoire, points
│   ├── gameSession.ts      # Pile de retour et reprise de partie (localStorage)
│   ├── pairs.ts            # Catalogue de paires d'images (public/playing-pairs)
│   ├── gamesPlayedStorage.ts
│   ├── playCopy.ts         # Textes de règles
│   ├── logo.ts
│   ├── game.ui.ts          # Écrans et modales
│   └── ghost-frame.css     # Cartes, animations, modales
└── test/                   # Tests Vitest

public/                     # Uniquement ce qui est servi
├── playing-pairs/          # 32 paires jouées + pairs.json (WebP)
├── loading/                # Fonds de l'écran de chargement
├── logo/, Expert/Novice/Fantome.webp, icônes PWA, manifest.json

design/                     # Non déployé
├── source/                 # Logos, fonds et visuels sources
├── archive/                # Anciens jeux de paires (v0 à v3, démo de rôles)
└── scripts/                # Scripts Python de traitement des visuels
```

## Ajouter ou changer une paire

1. Placer les deux images dans `public/playing-pairs/paire-NN/` (portrait 9:16, WebP qualité 85 conseillé).
2. Ajouter l'entrée dans `public/playing-pairs/pairs.json` : `{ "id": "paire-NN", "label": "…", "images": ["PNNA.webp", "PNNB.webp"] }`.

L'ordre du manifeste est l'ordre de jeu : le champ « parties déjà jouées » saute les N premières paires.

## Données

La partie en cours est sauvegardée dans `localStorage` (`ghostframe-live-game`) pour survivre à un
rechargement. Le compteur de parties jouées est dans `ghostframe-games-played`. Pas de compte, pas de serveur.

## Boutique (en préparation)

La boutique de packs payants est masquée tant que `VITE_SHOP_ENABLED` ne vaut pas `1` (défini sur Vercel en Preview uniquement).
Plan complet : `docs/boutique/PLAN.md`. Les fonctions serveur sont dans `api/` (Vercel Functions).

| Variable | Rôle |
| --- | --- |
| `SHOPIFY_STORE_DOMAIN` | Boutique Shopify « Ghost frame » (`ghost-frame.myshopify.com`) |
| `SHOPIFY_STOREFRONT_ACCESS_TOKEN` | Jeton public du canal Headless « Ghost Frame Headless » (secret Vercel) |
| `VITE_SHOP_ENABLED` | `1` pour afficher le bouton Boutique |

Les packs sont les produits de la collection Shopify `ghostframe-packs`, avec les métachamps `ghostframe.pack_id`
et `ghostframe.pair_count`, publiés sur le canal Headless.

## Licence

MIT, voir [LICENSE](LICENSE).
