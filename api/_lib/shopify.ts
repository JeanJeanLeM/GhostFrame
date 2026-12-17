/**
 * Shopify Storefront API client for the pack shop.
 *
 * Packs are the products of the `ghostframe-packs` collection. Each product carries two
 * metafields (namespace `ghostframe`, exposed to the Storefront API in the Shopify admin):
 * - `pack_id`: folder of the pack in the private Blob store (`packs/<pack_id>/`);
 * - `pair_count`: number of pairs in the pack.
 * Price and currency always come from Shopify, never from this code.
 */

export const PACKS_COLLECTION_HANDLE = 'ghostframe-packs'
export const DEFAULT_STOREFRONT_API_VERSION = '2026-10'

/** Reads SHOPIFY_STORE_DOMAIN, SHOPIFY_STOREFRONT_ACCESS_TOKEN and SHOPIFY_STOREFRONT_API_VERSION. */
export type ShopifyEnv = Record<string, string | undefined>

export interface Pack {
  /** Blob folder name, also the id used by the game. */
  id: string
  /** Shopify product GID, needed later to build the cart. */
  productId: string
  /** Shopify variant GID of the single pack variant. */
  variantId: string | null
  title: string
  description: string
  /** Price as a decimal string from Shopify, e.g. "2.99". */
  price: string
  currency: string
  pairCount: number | null
  cover: { url: string; alt: string | null } | null
}

export class ShopifyConfigError extends Error {}
export class ShopifyRequestError extends Error {}

const PACKS_QUERY = /* GraphQL */ `
  query Packs($handle: String!) @inContext(country: FR, language: FR) {
    collection(handle: $handle) {
      products(first: 50) {
        nodes {
          id
          title
          description
          availableForSale
          featuredImage { url altText }
          variants(first: 1) { nodes { id } }
          priceRange { minVariantPrice { amount currencyCode } }
          packId: metafield(namespace: "ghostframe", key: "pack_id") { value }
          pairCount: metafield(namespace: "ghostframe", key: "pair_count") { value }
        }
      }
    }
  }
`

interface ProductNode {
  id: string
  title: string
  description: string
  availableForSale: boolean
  featuredImage: { url: string; altText: string | null } | null
  variants: { nodes: { id: string }[] }
  priceRange: { minVariantPrice: { amount: string; currencyCode: string } }
  packId: { value: string } | null
  pairCount: { value: string } | null
}

interface PacksResponse {
  data?: { collection: { products: { nodes: ProductNode[] } } | null }
  errors?: { message: string }[]
}

/** Runs one Storefront GraphQL query. Throws on missing config, HTTP errors and GraphQL errors. */
export async function storefrontQuery<T>(
  query: string,
  variables: Record<string, unknown>,
  env: ShopifyEnv,
  fetchImpl: typeof fetch = fetch
): Promise<T> {
  const domain = env.SHOPIFY_STORE_DOMAIN?.trim()
  const token = env.SHOPIFY_STOREFRONT_ACCESS_TOKEN?.trim()
  if (!domain || !token) {
    throw new ShopifyConfigError('SHOPIFY_STORE_DOMAIN ou SHOPIFY_STOREFRONT_ACCESS_TOKEN manquant')
  }
  const host = domain.replace(/^https?:\/\//, '').replace(/\/+$/, '')
  const version = env.SHOPIFY_STOREFRONT_API_VERSION?.trim() || DEFAULT_STOREFRONT_API_VERSION
  const res = await fetchImpl(`https://${host}/api/${version}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': token,
    },
    body: JSON.stringify({ query, variables }),
  })
  if (!res.ok) {
    throw new ShopifyRequestError(`Shopify a répondu ${res.status}`)
  }
  const body = (await res.json()) as T & { errors?: { message: string }[] }
  if (body.errors?.length) {
    throw new ShopifyRequestError(`Erreur GraphQL Shopify : ${body.errors.map((e) => e.message).join(' ; ')}`)
  }
  return body
}

/** Maps one Shopify product to a pack, or null when it cannot be sold as a pack. */
export function toPack(node: ProductNode): Pack | null {
  const id = node.packId?.value?.trim()
  if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id) || !node.availableForSale) return null
  const count = Number.parseInt(node.pairCount?.value ?? '', 10)
  return {
    id,
    productId: node.id,
    variantId: node.variants.nodes[0]?.id ?? null,
    title: node.title,
    description: node.description,
    price: node.priceRange.minVariantPrice.amount,
    currency: node.priceRange.minVariantPrice.currencyCode,
    pairCount: Number.isFinite(count) && count > 0 ? count : null,
    cover: node.featuredImage ? { url: node.featuredImage.url, alt: node.featuredImage.altText } : null,
  }
}

/** Lists the packs on sale, in collection order. An absent collection gives an empty list. */
export async function listPacks(env: ShopifyEnv, fetchImpl: typeof fetch = fetch): Promise<Pack[]> {
  const body = await storefrontQuery<PacksResponse>(PACKS_QUERY, { handle: PACKS_COLLECTION_HANDLE }, env, fetchImpl)
  const nodes = body.data?.collection?.products.nodes ?? []
  return nodes.map(toPack).filter((p): p is Pack => p !== null)
}

// --- Checkout and webhook support ---

/** Cart attribute that carries the player id to the order (as an order note attribute). */
export const USER_ID_ATTRIBUTE = 'ghostframe_user_id'

const CART_CREATE = /* GraphQL */ `
  mutation CartCreate($input: CartInput!) @inContext(country: FR, language: FR) {
    cartCreate(input: $input) {
      cart { id checkoutUrl }
      userErrors { field message }
    }
  }
`

/** Creates a one-pack cart for a signed-in player and returns Shopify's checkout URL. */
export async function createPackCheckout(
  input: { variantId: string; email: string; userId: string },
  env: ShopifyEnv,
  fetchImpl: typeof fetch = fetch
): Promise<string> {
  const body = await storefrontQuery<{
    data?: { cartCreate: { cart: { checkoutUrl: string } | null; userErrors: { message: string }[] } }
  }>(
    CART_CREATE,
    {
      input: {
        lines: [{ merchandiseId: input.variantId, quantity: 1 }],
        buyerIdentity: { email: input.email, countryCode: 'FR' },
        attributes: [{ key: USER_ID_ATTRIBUTE, value: input.userId }],
      },
    },
    env,
    fetchImpl
  )
  const result = body.data?.cartCreate
  if (!result?.cart || result.userErrors.length) {
    throw new ShopifyRequestError(`Panier refusé : ${result?.userErrors.map((e) => e.message).join(' ; ') || 'réponse vide'}`)
  }
  return result.cart.checkoutUrl
}

const PRODUCT_PACK = /* GraphQL */ `
  query ProductPack($id: ID!) {
    product(id: $id) { packId: metafield(namespace: "ghostframe", key: "pack_id") { value } }
  }
`

/** Pack id of a Shopify product (numeric id from a webhook, or GID), or null if it is not a pack. */
export async function packIdForProduct(productId: string | number, env: ShopifyEnv, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const gid = String(productId).startsWith('gid://') ? String(productId) : `gid://shopify/Product/${productId}`
  const body = await storefrontQuery<{ data?: { product: { packId: { value: string } | null } | null } }>(
    PRODUCT_PACK,
    { id: gid },
    env,
    fetchImpl
  )
  const value = body.data?.product?.packId?.value?.trim()
  return value && /^[a-z0-9][a-z0-9-]*$/.test(value) ? value : null
}
