// The latest articles of the blog of the shop, for the section « Articles du blog » (api/storefront/blog.php): `category` (the id of a category of the blog), `featured=1`, `limit` (1 to 24).
// Each card has its address in the language of the page.
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const { lang, prefix } = langOf(event)
  const category = Math.max(0, Math.floor(Number(query.category) || 0))
  const limit = Math.max(1, Math.min(24, Math.floor(Number(query.limit) || 3)))
  const answer = await digipart(event, 'blog.php', { ...previewQuery(event), LanguageIsoCode: lang, IdCategory: category || '', Featured: String(query.featured) === '1' ? 1 : '', Limit: limit }).catch(() => null)
  return { Posts: blogCards(answer?.Posts, prefix, lang), Total: Number(answer?.Total) || 0 }
})
