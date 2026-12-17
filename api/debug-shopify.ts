import { storefrontQuery } from './_lib/shopify.js'

// Temporary diagnostic (throwaway branch): what the Storefront token sees. No secrets returned.
export default {
  async fetch() {
    try {
      const body = await storefrontQuery<unknown>(
        `query { shop { name primaryDomain { host } } collection(handle: "ghostframe-packs") { id title } products(first: 5) { nodes { title handle } } collections(first: 5) { nodes { handle } } }`,
        {},
        process.env
      )
      return Response.json(body, { headers: { 'Cache-Control': 'no-store' } })
    } catch (e) {
      return Response.json({ error: String(e) }, { status: 500, headers: { 'Cache-Control': 'no-store' } })
    }
  },
}
