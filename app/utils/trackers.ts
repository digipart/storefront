// The marketing trackers of the site (Digipart: Préférences > Suivi marketing et cookies). The shop gives identifiers only; the code of each tool is written here and loaded in the browser, after
// the visitor agreed (app/composables/useConsent.ts). An event of the shop (a product seen, an add to cart, an order) goes to `dataLayer` (Google Tag Manager reads it) and to the tools loaded.
type Ecommerce = Record<string, unknown>
const SHAPES: Record<string, RegExp> = { Gtm: /^GTM-[A-Z0-9]{4,12}$/, Ga4: /^G-[A-Z0-9]{6,14}$/, Hotjar: /^[0-9]{5,10}$/, MetaPixel: /^[0-9]{5,30}$/, Klaviyo: /^[A-Za-z0-9]{4,12}$/ }
const loaded: Record<string, boolean> = {}
const events: { name: string, data: Ecommerce }[] = []   // the events of this visit so far: a tool loaded later is told them
let consentSent = ''

/** The identifier of a tool when it has the shape of one, else ''. */
export const trackerId = (tracking: any, name: string): string => (SHAPES[name]?.test(String(tracking?.[name] || '')) ? String(tracking[name]) : '')

function layer(): unknown[] { const w = window as any; w.dataLayer = w.dataLayer || []; return w.dataLayer }
function gtag(..._args: unknown[]) { layer().push(arguments) }   // Google reads the `arguments` object itself, not an array
function script(src: string) { const tag = document.createElement('script'); tag.async = true; tag.src = src; document.head.appendChild(tag) }
function klaviyo(...args: unknown[]) { const w = window as any; if (w.klaviyo && typeof w.klaviyo.push === 'function') { w.klaviyo.push(args) } else { (w._klOnsite = w._klOnsite || []).push(args) } }

/** What the visitor allows, told to Google (Consent Mode v2): everything refused until a choice, then the choice. Not sent when the shop has its own consent tool (`banner` false). */
export function tellConsent(banner: boolean, decided: boolean, analytics: boolean, marketing: boolean) {
  if (!banner) { return }
  const state = { analytics_storage: analytics ? 'granted' : 'denied', ad_storage: marketing ? 'granted' : 'denied', ad_user_data: marketing ? 'granted' : 'denied', ad_personalization: marketing ? 'granted' : 'denied' }
  const mark = JSON.stringify(state)
  if (consentSent === '') { gtag('consent', 'default', decided ? state : { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }) } else if (mark !== consentSent) { gtag('consent', 'update', state) }
  if ((window as any).fbq && loaded.MetaPixel) { (window as any).fbq('consent', marketing ? 'grant' : 'revoke') }
  consentSent = mark
}

/** Loads the tools the visitor allows, once each. */
export function loadTrackers(tracking: any, analytics: boolean, marketing: boolean) {
  const w = window as any
  const gtm = trackerId(tracking, 'Gtm'), ga4 = trackerId(tracking, 'Ga4'), hotjar = trackerId(tracking, 'Hotjar'), meta = trackerId(tracking, 'MetaPixel'), key = trackerId(tracking, 'Klaviyo')
  if (gtm && (analytics || marketing) && !loaded.Gtm) {
    loaded.Gtm = true
    layer().push({ 'gtm.start': Date.now(), event: 'gtm.js' })
    script('https://www.googletagmanager.com/gtm.js?id=' + gtm)
  }
  if (ga4 && analytics && !loaded.Ga4) {
    loaded.Ga4 = true
    gtag('js', new Date())
    gtag('config', ga4)
    script('https://www.googletagmanager.com/gtag/js?id=' + ga4)
    for (const event of events) { gtag('event', event.name, event.data) }
  }
  if (hotjar && analytics && !loaded.Hotjar) {
    loaded.Hotjar = true
    w.hj = w.hj || function () { (w.hj.q = w.hj.q || []).push(arguments) }
    w._hjSettings = { hjid: Number(hotjar), hjsv: 6 }
    script('https://static.hotjar.com/c/hotjar-' + hotjar + '.js?sv=6')
  }
  if (meta && marketing && !loaded.MetaPixel) {
    loaded.MetaPixel = true
    if (!w.fbq) {
      const fbq: any = w.fbq = function () { fbq.callMethod ? fbq.callMethod.apply(fbq, arguments) : fbq.queue.push(arguments) }
      if (!w._fbq) { w._fbq = fbq }
      fbq.push = fbq; fbq.loaded = true; fbq.version = '2.0'; fbq.queue = []
      script('https://connect.facebook.net/en_US/fbevents.js')
    }
    w.fbq('init', meta)
    w.fbq('track', 'PageView')
    for (const event of events) { toMeta(event.name, event.data) }
  }
  if (key && marketing && !loaded.Klaviyo) {
    loaded.Klaviyo = true
    w._klOnsite = w._klOnsite || []
    script('https://static.klaviyo.com/onsite/js/klaviyo.js?company_id=' + key)
    for (const event of events) { toKlaviyo(event.name, event.data) }
  }
}

/** Whether a tool is loaded (the visitor allowed it). */
export const trackerLoaded = (name: string): boolean => !!loaded[name]

/** Another page of the same visit (the site changes page without loading a new document). */
export function trackPage() {
  const w = window as any
  if (loaded.MetaPixel && w.fbq) { w.fbq('track', 'PageView') }
  if (loaded.Hotjar && w.hj) { w.hj('stateChange', location.pathname) }
}

/** Who the customer is, for Klaviyo (only once Klaviyo is loaded: the visitor allowed marketing). */
export function identifyCustomer(customer: any) {
  const email = String(customer?.Email || '')
  if (!loaded.Klaviyo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { return }
  klaviyo('identify', { email, ...(customer.Firstname ? { first_name: String(customer.Firstname) } : {}), ...(customer.Lastname ? { last_name: String(customer.Lastname) } : {}) })
}

const META: Record<string, string> = { view_item: 'ViewContent', add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout', add_payment_info: 'AddPaymentInfo', purchase: 'Purchase', search: 'Search' }
function toMeta(name: string, data: Ecommerce) {
  const w = window as any, standard = META[name]
  if (!standard || !w.fbq) { return }
  const items = Array.isArray(data.items) ? data.items as any[] : []
  w.fbq('track', standard, name === 'search' ? { search_string: data.search_term } : { content_type: 'product', content_ids: items.map(item => String(item.item_id)), contents: items.map(item => ({ id: String(item.item_id), quantity: Number(item.quantity) || 1 })), value: data.value, currency: data.currency },
    ...(name === 'purchase' && data.transaction_id ? [{ eventID: 'order-' + data.transaction_id }] : []))
}
// (« Started Checkout » and the orders reach Klaviyo from Digipart itself: module Klaviyo)
const KLAVIYO: Record<string, string> = { view_item: 'Viewed Product', add_to_cart: 'Added to Cart' }
function toKlaviyo(name: string, data: Ecommerce) {
  const metric = KLAVIYO[name], item = Array.isArray(data.items) ? (data.items as any[])[0] : null
  if (!metric || !item) { return }
  klaviyo('track', metric, { ProductID: item.item_id, ProductName: item.item_name, Brand: item.item_brand, Variant: item.item_variant, Price: item.price, Quantity: item.quantity, URL: location.origin + location.pathname, Currency: data.currency })
}

/** An event of the shop, in the words of Google Analytics 4 (view_item, add_to_cart, purchase…). */
export function sendTrack(name: string, data: Ecommerce) {
  if (typeof window === 'undefined') { return }
  events.push({ name, data })
  if (events.length > 30) { events.shift() }
  layer().push({ ecommerce: null })
  layer().push({ event: name, ecommerce: data })
  if (loaded.Ga4) { gtag('event', name, data) }
  if (loaded.MetaPixel) { toMeta(name, data) }
  if (loaded.Klaviyo) { toKlaviyo(name, data) }
}
