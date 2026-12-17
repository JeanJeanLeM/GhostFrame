# Brief : images d'aperçu des packs de la boutique

*Pour la session Contenu. Rédigé le 17/12/2026 par la session Boutique.*

La boutique (PR #24) montre 12 packs « Bientôt ». Chacun n'a aujourd'hui qu'un visuel neutre (dégradé
+ emoji). Il faut **une image d'aperçu par pack** : une seule image, qui donne envie, sans dévoiler
la paire complète.

## Format

| Point | Valeur |
| --- | --- |
| Nombre | 12 images, une par pack (identifiants ci-dessous) |
| Cadre | Portrait **9:16**, comme les images du jeu |
| Fichier | WebP, qualité 80, **1080 × 1920**, moins de 300 Ko |
| Emplacement | `public/shop/previews/<id>.webp` (public : ce n'est qu'un aperçu) |
| Branchement | Renseigner `previewImage: '/shop/previews/<id>.webp'` dans `api/_lib/catalogue.ts` |
| Choix de l'image | L'image **A** (la scène « normale ») d'une paire du pack, pas l'image détournée : l'aperçu donne le décor, la surprise reste dans le jeu |

## Règles

- **Aucune personne réelle vivante**, ni ressemblance reconnaissable (voir `droit-image-personnalites.md`).
  Figures historiques mortes depuis longtemps : oui. Politique : uniquement des personnages inventés.
- **Ni texte, ni logo, ni marque** dans l'image.
- Rien de dégradant, sexuel ou violent.
- Garder le **style annoncé** par le pack (filtres de la boutique) : c'est ce que le joueur a choisi.
- La boutique affiche déjà la mention « images générées par IA » sur l'accueil ; rien à ajouter dans l'image.

## Les 12 aperçus

Les prompts sont en anglais, sur le modèle de `idees-paires.md`.

| Id | Pack | Style | Prompt de l'image d'aperçu |
| --- | --- | --- | --- |
| `paparazzi` | Paparazzi | Photo réaliste | Vertical 9:16 photo, an invented glamorous movie star in a sequined gown waving on a red carpet at night, wall of photographers with flashes in the background, velvet ropes, cinematic lighting, no recognizable real person, no text, no logos. |
| `histoire-de-france` | Histoire de France | Peinture | Vertical 9:16 oil painting style, King Louis XIV in a long curly wig and blue fleur-de-lis ermine mantle admiring his reflection in a tall gilded mirror, Hall of Mirrors with crystal chandeliers, warm candlelight, rich baroque palette, no text. |
| `elysee` | Coulisses de l'Élysée | Illustration / BD | Vertical 9:16 French comic book illustration, clean ink lines and flat colors, an invented middle-aged president in a dark suit giving a televised address at a desk, French flag and EU flag behind him, gilded palace office, humorous tone, not resembling any real politician, no text. |
| `campagne-electorale` | Campagne électorale | Photo réaliste | Vertical 9:16 photo, an invented smiling candidate in a navy suit shaking hands at a busy French open-air market, stalls with vegetables and cheese, campaign team with clipboards, morning light, not resembling any real politician, no posters with text, no logos. |
| `animaux` | Animaux | Photo réaliste | Vertical 9:16 wildlife photo, a flock of pink flamingos standing in a shallow turquoise lagoon at golden hour, reflections on the water, soft mist, no text. |
| `quotidien-detourne` | Quotidien détourné | Photo réaliste | Vertical 9:16 photo, a cozy French kitchen breakfast scene, a chrome toaster popping two golden slices of bread, coffee bowl, croissant, jam jar, morning sunlight through the window, no text, no logos. |
| `matieres-folles` | Matières folles | Photo réaliste | Vertical 9:16 product-style photo, a white plastic garden chair standing alone on a green lawn, soft daylight, shallow depth of field, clean composition, no text. |
| `pinceau-contre-vecteur` | Pinceau contre vecteur | Peinture | Vertical 9:16 thick impasto oil painting, a lighthouse on a rocky cliff during a storm, crashing waves, dramatic sky, visible brushstrokes, no text. |
| `musee-sens-dessus-dessous` | Musée sens dessus dessous | Peinture | Vertical 9:16 French impressionist painting style, a summer picnic on the grass by a river, people in 1870s clothing, parasols, dappled sunlight through trees, loose brushwork, no text. |
| `cartes-postales` | Cartes postales d'antan | Rétro / vintage | Vertical 9:16 hand-colored vintage postcard style circa 1910, the beach of a Normandy seaside resort with striped bathing cabins and strollers in period clothing, faded pastel colors, slight paper grain, no text. |
| `grandes-inventions` | Grandes inventions | Rétro / vintage | Vertical 9:16 sepia-toned photo style, 1880s engineer Gustave Eiffel with a white beard and dark frock coat, leaning over a tall scale model of an iron lattice tower, workshop with blueprints and drafting tools, window light, no text. |
| `contes` | Contes de fées | Illustration / BD | Vertical 9:16 storybook animation style illustration, Cinderella in a blue ball gown running down a palace staircase at midnight, a glass slipper left on a step, starry sky, warm magical glow, no text. |

Deux prompts reprennent tels quels des paires de `idees-paires.md` (Louis XIV, Gustave Eiffel), pour
que l'aperçu corresponde à une vraie paire du pack.

## Livraison

1. Ajouter les 12 fichiers dans `public/shop/previews/` sur une branche `claude/…`, avec
   `previewImage` renseigné dans `api/_lib/catalogue.ts`.
2. Lancer `npm test` (le test du catalogue vérifie les identifiants) et `npm run build`.
3. Prévenir la session Boutique : elle ajuste la carte (l'aperçu passe en portrait) et vérifie le rendu
   sur la preview.
