// The block « Produits » of the content editor of Digipart: `<div data-products="1,2" class="sf-b sf-b-products …"></div>` in the HTML of an article, a page or a lookbook text.
const BLOCK = /<div data-products="(\d{1,10}(?:,\d{1,10}){0,11})"/g

/** The ids of the products the blocks of some HTML name (24 at most). */
export function richProductIds(...htmls: unknown[]): number[] {
  const ids = new Set<number>()
  for (const html of htmls) {
    for (const found of String(html ?? '').matchAll(BLOCK)) { found[1]!.split(',').forEach(id => ids.add(Number(id))) }
  }
  return [...ids].filter(id => id > 0).slice(0, 24)
}

/** Those products as the site draws them, by id; one that is not sold here is left out. */
export async function richProducts(event: any, htmls: unknown[], lang: string, prefix: string, priceBase: string): Promise<Record<number, any>> {
  const products: Record<number, any> = {}
  await Promise.all(richProductIds(...htmls).map(async (id) => { const product = await loadProduct(event, id, lang, prefix, visitorCurrency(event), priceBase).catch(() => null); if (product) { products[id] = product } }))
  return products
}
