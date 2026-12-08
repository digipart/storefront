// What Digipart's popup loader asks (server/utils/popups.ts): its scripts, the popups of the page, their products, and what the visitor did (seen, clicked, form sent, code won put on the cart).
// Only these addresses and these fields pass; the sales channel is the one of the site, the customer and the cart are those of the visit. Nothing when the shop turned the popups off
// (Préférences > Popups) or in a theme preview.
const SCRIPTS = ['embed/js/popup-loader.js', 'embed/js/popup-wheel.js']
const FIELDS: Record<string, { method: 'GET' | 'POST', fields: Record<string, RegExp | number> }> = {
  'api/popup/serve.php': { method: 'GET', fields: { PageUrl: 600, LanguageIsoCode: /^[a-z]{2,3}$/i, VisitorId: /^v_[a-z0-9_]{1,60}$/i, PageViewCount: /^\d{1,6}$/, DeviceType: /^(desktop|tablet|mobile)$/ } },
  'api/popup/products.php': { method: 'GET', fields: { IdPopup: /^\d{1,10}$/, LanguageIsoCode: /^[a-z]{2,3}$/i, CurrencyIsoCode: /^[A-Z]{3}$/, ProductId: /^\d{1,10}$/ } },
  'api/popup/track-impression.php': { method: 'POST', fields: { IdPopup: /^\d{1,10}$/, VisitorId: /^v_[a-z0-9_]{1,60}$/i, PageUrl: 600, LanguageIsoCode: /^[a-z]{2,3}$/i } },
  'api/popup/track-click.php': { method: 'POST', fields: { IdPopup: /^\d{1,10}$/, IdProduct: /^\d{1,10}$/, VisitorId: /^v_[a-z0-9_]{1,60}$/i, LanguageIsoCode: /^[a-z]{2,3}$/i } },
  'api/popup/submit.php': { method: 'POST', fields: { IdPopup: /^\d{1,10}$/, VisitorId: /^v_[a-z0-9_]{1,60}$/i, LanguageIsoCode: /^[a-z]{2,3}$/i, Fields: 20000 } },
  'api/cart/promocode/add.php': { method: 'POST', fields: { PromoCode: /^[\w.-]{1,60}$/ } },
}

export default defineEventHandler(async (event) => {
  const path = String(getRouterParam(event, 'path') || '')
  const site = await digipart<any>(event, '').catch(() => null)
  if (!site || site.Preferences?.Popups === false || Object.keys(previewQuery(event)).length) { throw createError({ statusCode: 404, statusMessage: 'no-popups' }) }
  if (SCRIPTS.includes(path)) {
    if (event.method !== 'GET') { throw createError({ statusCode: 405 }) }
    const body = await popupScript(event, path)
    if (!body) { throw createError({ statusCode: 502, statusMessage: 'digipart' }) }
    setResponseHeaders(event, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' })
    return body
  }
  const rule = FIELDS[path]
  if (!rule || event.method !== rule.method) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const given: Record<string, unknown> = rule.method === 'GET' ? getQuery(event) : ((await readBody(event).catch(() => null)) || {})
  const fields: Record<string, string> = {}
  for (const [name, shape] of Object.entries(rule.fields)) {
    const value = typeof given[name] === 'string' || typeof given[name] === 'number' ? String(given[name]) : ''
    if (value !== '' && (typeof shape === 'number' ? value.length <= shape : shape.test(value))) { fields[name] = value }
  }
  const ip = visitorIp(event) || ''
  if (rule.method === 'POST') {
    sameSiteOnly(event)
    const form = path === 'api/popup/submit.php' || path === 'api/cart/promocode/add.php'
    if (!popupAllowed((form ? 'form:' : 'seen:') + ip, form ? 12 : 240, 600)) { throw createError({ statusCode: 429, statusMessage: 'too-many' }) }
  }
  // a code won in a popup goes on the cart of this visit, never on a cart the page names
  // (an answer that is not JSON makes the loader keep the code and try again later, where a JSON refusal makes it drop the code)
  const later = (status: number) => { setResponseStatus(event, status); setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8'); return 'later' }
  const promo = path === 'api/cart/promocode/add.php'
  if (promo) {
    const id = cartId(event)
    if (!id || !fields.PromoCode) { return later(409) }
    fields.IdCart = String(id)
    forget(event)
  }
  const answer = await popupCall(event, rule.method, path, fields)
  if (answer.data === null) { if (promo) { return later(502) } throw createError({ statusCode: 502, statusMessage: 'digipart' }) }
  setResponseStatus(event, answer.status >= 200 && answer.status < 500 ? answer.status : 502)
  return answer.data
})
