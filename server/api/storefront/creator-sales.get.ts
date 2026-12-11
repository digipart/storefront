// The signed-in creator's link, promo code and sales (commission of the module « Créateurs »): {Sales: {...} | null, Origin}. Never kept.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (!creatorToken(event)) { return { Sales: null } }
  const url = getRequestURL(event, { xForwardedHost: true, xForwardedProto: true })
  const { prefix } = langOf(event)
  const slug = String(getQuery(event).slug || '')
  const link = /^[a-z0-9][a-z0-9-]{0,69}$/.test(slug) ? url.origin + (prefix || '') + '/?c=' + slug : ''
  return { Sales: await creatorSales(event, link) }
})
