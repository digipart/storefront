// The creators a section shows (api/storefront/creators.php): the pages online, the latest first, `limit` (1 to 12); `product` (an id): only those who show this product (« Porté par »).
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const { lang, prefix } = langOf(event)
  const product = Math.max(0, Math.floor(Number(query.product) || 0))
  const limit = Math.max(1, Math.min(12, Math.floor(Number(query.limit) || 4)))
  const answer = await digipart(event, 'creators.php', { LanguageIsoCode: lang, IdProduct: product || '', Limit: limit }).catch(() => null)
  return { Creators: creatorCards(answer?.Creators, prefix).slice(0, limit), Url: creatorsUrl(prefix) }
})
