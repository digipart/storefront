// Store pick-up on the order page: whether the articles of the cart are in each shop that shows its stock ({Stores: {IdStore: 'all' | 'part' | 'none'}}).
export default defineEventHandler(async (event) => {
  const { lang, prefix } = langOf(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return readPickupStock(event, lang, prefix)
})
