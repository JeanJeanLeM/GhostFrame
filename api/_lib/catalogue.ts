/**
 * Shop catalogue (no payment yet): packs players can explore and vote for.
 * The most wanted packs are produced first. Prices are indicative.
 *
 * Packs never show real living people. "Politique française" uses invented characters
 * (the president, the minister...), see docs/boutique/droit-image-personnalites.md.
 */

export const STYLES = {
  photo: 'Photo réaliste',
  peinture: 'Peinture',
  illustration: 'Illustration / BD',
  retro: 'Rétro / vintage',
} as const

export const HUMOURS = {
  politique: 'Politique française',
  histoire: 'Histoire de France',
  incongru: 'Situation incongrue',
  texture: 'Texture modifiée',
} as const

export type StyleId = keyof typeof STYLES
export type HumourId = keyof typeof HUMOURS

export interface CataloguePack {
  id: string
  title: string
  pitch: string
  /** One example pair, described in words until the preview image exists. */
  example: string
  pairCount: number
  /** Indicative price in euros (incl. VAT). */
  price: number
  styles: StyleId[]
  humours: HumourId[]
  status: 'soon' | 'available'
  /** Neutral visual until a real preview image is produced. */
  visual: { emoji: string; from: string; to: string }
  /** Public preview image (one image of the pack), when produced. */
  previewImage?: string
}

export const CATALOGUE: CataloguePack[] = [
  {
    id: 'paparazzi',
    title: 'Paparazzi',
    pitch: 'Tapis rouge, concerts, yachts : des stars inventées prises sur le vif… avec un détail qui cloche.',
    example: 'Une star salue la foule sur le tapis rouge, mais ses lunettes de soleil sont des tranches de concombre.',
    pairCount: 15, price: 4.99, styles: ['photo'], humours: ['incongru'], status: 'soon',
    visual: { emoji: '📸', from: '#1f2937', to: '#b91c1c' },
  },
  {
    id: 'histoire-de-france',
    title: 'Histoire de France',
    pitch: 'Le Roi-Soleil, Vercingétorix, Pasteur… les grandes figures du passé dans des tableaux presque fidèles.',
    example: 'Louis XIV s\u2019admire dans la galerie des Glaces… ou dans la cabine d\u2019essayage d\u2019un centre commercial.',
    pairCount: 15, price: 4.99, styles: ['peinture'], humours: ['histoire'], status: 'soon',
    visual: { emoji: '👑', from: '#7c2d12', to: '#d97706' },
  },
  {
    id: 'elysee',
    title: 'Coulisses de l\u2019Élysée',
    pitch: 'Le président, la ministre et le porte-parole (tous inventés) dans les petits moments de la vie politique.',
    example: 'Le président prononce ses vœux devant le drapeau… posé sur une planche à repasser.',
    pairCount: 15, price: 4.99, styles: ['illustration'], humours: ['politique'], status: 'soon',
    visual: { emoji: '🏛️', from: '#1e3a8a', to: '#dc2626' },
  },
  {
    id: 'campagne-electorale',
    title: 'Campagne électorale',
    pitch: 'Meetings, marchés, débats télévisés : des candidats imaginaires en pleine campagne.',
    example: 'Un candidat serre des mains au marché, mais il tend une baguette au lieu de sa main.',
    pairCount: 15, price: 4.99, styles: ['photo'], humours: ['politique', 'incongru'], status: 'soon',
    visual: { emoji: '🗳️', from: '#0f766e', to: '#2563eb' },
  },
  {
    id: 'animaux',
    title: 'Animaux',
    pitch: 'Paresseux, flamants, manchots : la nature telle qu\u2019on la connaît, à un détail près.',
    example: 'Des flamants roses dans un lac… ou des flamants en guimauve.',
    pairCount: 15, price: 4.99, styles: ['photo'], humours: ['incongru', 'texture'], status: 'soon',
    visual: { emoji: '🦩', from: '#be185d', to: '#f59e0b' },
  },
  {
    id: 'quotidien-detourne',
    title: 'Quotidien détourné',
    pitch: 'Le petit-déjeuner, la salle de bain, le supermarché : tout est normal, ou presque.',
    example: 'Un grille-pain éjecte deux tartines… ou deux disquettes.',
    pairCount: 15, price: 4.99, styles: ['photo'], humours: ['incongru'], status: 'soon',
    visual: { emoji: '🍳', from: '#065f46', to: '#84cc16' },
  },
  {
    id: 'matieres-folles',
    title: 'Matières folles',
    pitch: 'Les mêmes objets, mais en laine, en gelée, en béton ou en chocolat.',
    example: 'Une chaise de jardin en plastique blanc… ou en gelée verte tremblotante.',
    pairCount: 15, price: 4.99, styles: ['photo'], humours: ['texture'], status: 'soon',
    visual: { emoji: '🧶', from: '#6d28d9', to: '#ec4899' },
  },
  {
    id: 'pinceau-contre-vecteur',
    title: 'Pinceau contre vecteur',
    pitch: 'La même scène, peinte à l\u2019huile d\u2019un côté, dessinée en aplats vectoriels de l\u2019autre.',
    example: 'Un phare sous la tempête, en coups de pinceau épais… ou en formes géométriques lisses.',
    pairCount: 15, price: 4.99, styles: ['peinture', 'illustration'], humours: ['texture'], status: 'soon',
    visual: { emoji: '🎨', from: '#0e7490', to: '#facc15' },
  },
  {
    id: 'musee-sens-dessus-dessous',
    title: 'Musée sens dessus dessous',
    pitch: 'Des tableaux anciens tombés dans le domaine public, avec un intrus bien caché.',
    example: 'Un pique-nique impressionniste… où un convive tient un smartphone.',
    pairCount: 15, price: 4.99, styles: ['peinture'], humours: ['incongru'], status: 'soon',
    visual: { emoji: '🖼️', from: '#78350f', to: '#a16207' },
  },
  {
    id: 'cartes-postales',
    title: 'Cartes postales d\u2019antan',
    pitch: 'Villes, plages et monuments en couleurs passées, comme dans la boîte à souvenirs.',
    example: 'La plage de Deauville en 1910… avec un pédalo en forme de cygne géant.',
    pairCount: 15, price: 4.99, styles: ['retro'], humours: ['incongru'], status: 'soon',
    visual: { emoji: '✉️', from: '#92400e', to: '#fde68a' },
  },
  {
    id: 'grandes-inventions',
    title: 'Grandes inventions',
    pitch: 'Les ateliers des inventeurs français en photo sépia, avec quelques prototypes surprenants.',
    example: 'Gustave Eiffel penché sur une maquette de tour… en spaghettis.',
    pairCount: 15, price: 4.99, styles: ['retro'], humours: ['histoire', 'incongru'], status: 'soon',
    visual: { emoji: '⚙️', from: '#44403c', to: '#a8a29e' },
  },
  {
    id: 'contes',
    title: 'Contes de fées',
    pitch: 'Le Petit Chaperon rouge, Cendrillon, le Chat botté, en dessin animé, avec une touche de travers.',
    example: 'Cendrillon perd sa pantoufle de verre… ou sa chaussure de ski.',
    pairCount: 15, price: 4.99, styles: ['illustration'], humours: ['incongru'], status: 'soon',
    visual: { emoji: '🧚', from: '#7e22ce', to: '#38bdf8' },
  },
]

export function findPack(id: string): CataloguePack | undefined {
  return CATALOGUE.find((p) => p.id === id)
}
