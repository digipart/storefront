import type { H3Event } from 'h3'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'

const run = promisify(execFile)

// The creators of the shop (module « Créateurs » of Digipart). Their pages are read with the key of the front (api/storefront/creators.php, creator.php). What a creator changes goes through
// api/creator/* with the creator's own token, kept in a cookie the scripts of the page cannot read (`sf_creator`) and sent to Digipart from this server only.
const COOKIE = 'sf_creator'
const SIGNED = 'sf_creator_on'   // readable by the page: a creator is signed in (the link bar shows), never the token
const REF = 'sf_c'               // the creator whose link brought the visitor
const REF_CART = 'sf_cb'         // the cart already tied to that creator
const SLUG = /^[a-z0-9][a-z0-9-]{0,69}$/
const line = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max)
const text = (value: unknown, max: number) => String(value ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]+/g, ' ').trim().slice(0, max)
const https = (value: unknown) => (/^https?:\/\/[^\s"'<>]+$/.test(String(value ?? '')) ? String(value) : '')
const pin = (value: unknown) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Math.max(0, Math.min(100, Number(value))))

export const creatorUrl = (prefix: string, slug: string) => prefix + '/creator/' + slug
export const creatorsUrl = (prefix: string) => prefix + '/creators'
export const creatorStudioUrl = (prefix: string) => prefix + '/creators/me'
export const creatorJoinUrl = (prefix: string) => prefix + '/creators/join'

export function creatorCards(list: unknown, prefix: string): any[] {
  return (Array.isArray(list) ? list : []).filter((c: any) => c && SLUG.test(String(c.Slug))).map((c: any) => ({
    Id: Number(c.IdCreator) || 0, Slug: String(c.Slug), Url: creatorUrl(prefix, String(c.Slug)), Name: line(c.DisplayName, 120), Tagline: line(c.Tagline, 200), Avatar: https(c.AvatarUrl), Banner: https(c.BannerUrl),
  }))
}

const socials = (list: unknown) => (Array.isArray(list) ? list : []).map((s: any) => ({ Network: line(s?.Network, 30).toLowerCase(), Url: https(s?.Url) })).filter(s => s.Network && s.Url)
const looks = (list: unknown) => (Array.isArray(list) ? list : []).map((look: any) => ({
  Id: Number(look?.IdLook) || 0, Type: look?.MediaType === 'video' ? 'video' : 'image', Media: https(look?.MediaUrl), Poster: https(look?.PosterUrl), Caption: text(look?.Caption, 500),
  Status: ['pending', 'published', 'refused'].includes(String(look?.Status)) ? String(look.Status) : '', RefusedReason: line(look?.RefusedReason, 300),
  Products: (Array.isArray(look?.Products) ? look.Products : []).map((p: any) => ({ IdProduct: Number(p?.IdProduct) || 0, X: pin(p?.X), Y: pin(p?.Y) })).filter((p: any) => p.IdProduct > 0),
})).filter(look => look.Id > 0 && look.Media)
const ids = (list: unknown) => [...new Set((Array.isArray(list) ? list : []).map(Number).filter(n => Number.isInteger(n) && n > 0))]

/** The products of a page, by id: those the site sells (a product it no longer sells is simply not drawn). */
async function products(event: H3Event, list: number[], lang: string, prefix: string, priceBase: string): Promise<Record<number, any>> {
  const found: Record<number, any> = {}
  await Promise.all(list.slice(0, 180).map(async (id) => { const product = await loadProduct(event, id, lang, prefix, visitorCurrency(event), priceBase).catch(() => null); if (product) { found[id] = product } }))
  return found
}

/** The page of a creator as the site draws it (api/storefront/creator.php). */
export async function creatorPage(event: H3Event, raw: any, lang: string, prefix: string, priceBase: string) {
  const all = looks(raw.Looks), picks = ids(raw.PickIds)
  return {
    Id: Number(raw.IdCreator) || 0, Slug: String(raw.Slug), Url: creatorUrl(prefix, String(raw.Slug)), Name: line(raw.DisplayName, 120), Tagline: line(raw.Tagline, 200), Bio: text(raw.Bio, 4000),
    Avatar: https(raw.AvatarUrl), Banner: https(raw.Banner?.ImageUrl || raw.BannerUrl), BannerVideo: https(raw.Banner?.VideoUrl), Socials: socials(raw.Socials), Commercial: !!raw.Commercial,
    Looks: all, PickIds: picks, Products: await products(event, [...new Set([...picks, ...all.flatMap(look => look.Products.map((p: any) => p.IdProduct))])], lang, prefix, priceBase),
    Suggestions: creatorCards(raw.Suggestions, prefix), DateUpd: line(raw.DateUpd, 19),
    SeoTitle: line(raw.DisplayName, 120), SeoDescription: line(raw.Tagline || raw.Bio, 300),
  }
}

// ---- the creator who is signed in ----

export function creatorToken(event: H3Event): string {
  if (event.context.sfCreator !== undefined) { return String(event.context.sfCreator) }
  const value = getCookie(event, COOKIE) || ''
  return /^dpc1~[A-Za-z0-9_-]{10,600}~[A-Za-z0-9_-]{20,100}$/.test(value) ? value : ''
}

export function setCreatorToken(event: H3Event, token: string, expiresAt = '') {
  event.context.sfCreator = token
  const left = Math.floor((Date.parse(expiresAt) - Date.now()) / 1000)
  const secure = getRequestProtocol(event, { xForwardedProto: true }) === 'https'
  if (token) { setCookie(event, SIGNED, '1', { path: '/', httpOnly: false, sameSite: 'lax', secure, maxAge: left > 0 ? Math.min(left, 60 * 60 * 24 * 60) : 60 * 60 * 24 }) } else { deleteCookie(event, SIGNED, { path: '/' }) }
  if (token) { setCookie(event, COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: getRequestProtocol(event, { xForwardedProto: true }) === 'https', maxAge: left > 0 ? Math.min(left, 60 * 60 * 24 * 60) : 60 * 60 * 24 }) } else { deleteCookie(event, COOKIE, { path: '/' }) }
}

/** One call to api/creator/<name> of Digipart: {status, data}; status 0 when Digipart did not answer. A token Digipart refuses is dropped. */
export async function creatorCall(event: H3Event, name: string, options: { method?: 'GET' | 'POST', body?: Record<string, unknown>, query?: Record<string, string>, form?: FormData, open?: boolean, timeout?: number } = {}): Promise<{ status: number, data: any }> {
  const config = useRuntimeConfig(event), root = String(config.digipartUrl || config.localUrl || '').replace(/\/+$/, '')
  const token = options.open ? '' : creatorToken(event)
  if (!root || (!options.open && !token)) { return { status: root ? 401 : 0, data: null } }
  try {
    const answer = await $fetch.raw<any>(root + '/api/creator/' + name, {
      method: options.method || 'POST', query: options.query, retry: 0, timeout: options.timeout || 20000, ignoreResponseError: true, responseType: 'json',
      headers: token ? { Authorization: 'Bearer ' + token } : {}, body: options.form || (options.method === 'GET' ? undefined : (options.body || {})),
    })
    if (answer.status === 401 && token) { setCreatorToken(event, '') }
    return { status: answer.status, data: answer._data ?? null }
  } catch (error: any) {
    console.error('[creator] Digipart did not answer for ' + name + ': ' + String(error?.message || error).slice(0, 200))   // never the token, never the body
    return { status: 0, data: null }
  }
}

/** A photo of the signed-in creator, read by Digipart (api/creator/photo): {bytes, type}, null when it is not theirs or cannot be read. */
export async function creatorPhoto(event: H3Event, url: string): Promise<{ bytes: Buffer, type: string } | null> {
  const config = useRuntimeConfig(event), root = String(config.digipartUrl || config.localUrl || '').replace(/\/+$/, ''), token = creatorToken(event)
  if (!root || !token) { return null }
  try {
    const answer = await $fetch.raw<ArrayBuffer>(root + '/api/creator/photo', { query: { Url: url }, retry: 0, timeout: 30000, ignoreResponseError: true, responseType: 'arrayBuffer', headers: { Authorization: 'Bearer ' + token } })
    const type = String(answer.headers.get('content-type') || '').split(';')[0]!.trim()
    if (answer.status === 401) { setCreatorToken(event, '') }
    return answer.status === 200 && answer._data && ['image/jpeg', 'image/png', 'image/webp'].includes(type) ? { bytes: Buffer.from(answer._data), type } : null
  } catch (error: any) {
    console.error('[creator] Digipart did not answer for photo: ' + String(error?.message || error).slice(0, 200))
    return null
  }
}

// what Digipart says in English, said in French: the page shows it through w()
const SAID: Record<string, string> = {
  'A name is required.': 'Indiquez votre nom.',
  'A photo or a video is required.': 'Ajoutez une photo ou une vidéo.',
  'Add a profile picture and a bio before publishing.': 'Ajoutez une photo de profil et une bio avant de demander la mise en ligne.',
  'Applications are closed.': 'Les demandes sont fermées pour le moment.',
  'Confirm that you own the rights of this photo or video.': 'Confirmez que vous avez les droits sur cette photo ou cette vidéo.',
  'Send a JPEG, PNG or WebP photo (20 MB at most), or an MP4, MOV or WebM video.': 'Envoyez une photo JPEG, PNG ou WebP (20 Mo au plus), ou une vidéo MP4, MOV ou WebM.',
  'The current password is wrong.': 'Le mot de passe actuel est incorrect.',
  'The password cannot be the e-mail address.': 'Le mot de passe ne peut pas être votre adresse e-mail.',
  'The two passwords are different.': 'Les deux mots de passe sont différents.',
  'This account is closed.': 'Ce compte est fermé.',
  'This account is not active.': 'Ce compte n\'est pas encore ouvert.',
  'This e-mail address is not valid.': 'Cette adresse e-mail n\'est pas valide.',
  'This file is not a video.': 'Ce fichier n\'est pas une vidéo.',
  'This link is no longer valid: ask for a new one.': 'Ce lien n\'est plus valable : demandez-en un nouveau.',
  'This photo could not be read.': 'Cette photo est illisible.',
  'This video is larger than 200 MB.': 'Cette vidéo est trop lourde.',
  'Too many applications: try again tomorrow.': 'Trop de demandes : réessayez demain.',
  'Too many favourite products.': 'Vous avez atteint le nombre maximum de pièces favorites.',
  'Too many files sent: try again later.': 'Trop de fichiers envoyés : réessayez plus tard.',
  'You reached the maximum number of looks: delete one first.': 'Vous avez atteint le nombre maximum de looks : supprimez-en un d\'abord.',
}
/** The French sentence for what Digipart answered ('' when it went well). */
export function creatorError(answer: { status: number, data: any }): string {
  if (answer.status >= 200 && answer.status < 300) { return '' }
  if (answer.status === 0 || answer.status >= 500) { return answer.status === 503 ? 'Les pages de créateurs ne sont pas disponibles sur cette boutique.' : 'L\'espace créateur ne répond pas, merci de réessayer.' }
  if (answer.status === 401) { return 'Reconnectez-vous pour continuer.' }
  if (answer.status === 429) { return 'Trop de fichiers envoyés : réessayez plus tard.' }
  const said = String(answer.data?.message || '')
  if (said.startsWith('The password needs at least')) { return 'Le mot de passe doit faire au moins 10 caractères.' }
  return SAID[said] || 'Cette action n\'a pas pu être faite.'
}

/** The creator's own profile as the editing screen reads it (api/creator/me), with the products it shows. */
export async function creatorMine(event: H3Event, raw: any, lang: string, prefix: string, priceBase: string) {
  if (!raw || !(Number(raw.IdCreator) > 0)) { return null }
  const all = looks(raw.Looks), picks = ids(raw.PickIds)
  const found = await products(event, [...new Set([...picks, ...all.flatMap(look => look.Products.map((p: any) => p.IdProduct))])], lang, prefix, priceBase)
  return {
    Creator: {
      Id: Number(raw.IdCreator), Slug: SLUG.test(String(raw.Slug)) ? String(raw.Slug) : '', Url: SLUG.test(String(raw.Slug)) ? creatorUrl(prefix, String(raw.Slug)) : '', Name: line(raw.DisplayName, 120), Email: line(raw.Email, 190),
      PageStatus: ['draft', 'pending', 'published'].includes(String(raw.PageStatus)) ? String(raw.PageStatus) : 'draft', Moderated: raw.Moderated !== false,
      Avatar: https(raw.AvatarUrl), Banner: https(raw.Banner?.ImageUrl), BannerVideo: https(raw.Banner?.VideoUrl), Socials: socials(raw.Socials),
      Texts: (Array.isArray(raw.Texts) ? raw.Texts : []).filter((t: any) => /^[a-z]{2,3}$/.test(String(t?.LanguageIsoCode))).map((t: any) => ({ LanguageIsoCode: String(t.LanguageIsoCode), Tagline: line(t.Tagline, 200), Bio: text(t.Bio, 4000) })),
      Looks: all, PickIds: picks, Limits: { Looks: Number(raw.Limits?.Looks) || 60, Picks: Number(raw.Limits?.Picks) || 60 },
    },
    Products: found,
  }
}

// ---- commission: the visitor who came through a creator's link (`?c=<slug>`) ----

/** One call to api/storefront/creator-visit.php (never kept): a click to count, or a cart to tie to the creator. Null when Digipart did not answer. */
async function creatorVisit(event: H3Event, slug: string, idCart = 0, how: 'agreed' | 'asked' | 'peek' = 'agreed'): Promise<any> {
  const config = useRuntimeConfig(event)
  const fields: Record<string, string> = { Slug: slug, ...(idCart > 0 ? { IdCart: String(idCart) } : {}), ...(how === 'agreed' ? { Agreed: '1' } : how === 'peek' ? { Peek: '1' } : {}) }
  try {
    if (config.localApp) {
      const { stdout } = await run(String(config.localPhp || 'php'), [join(process.cwd(), 'dev', 'bridge.php'), String(config.localApp), 'creator-visit.php', JSON.stringify({ IdMarketPlace: String(config.idMarketPlace), ...fields })], { timeout: 15000 })
      return JSON.parse(stdout)
    }
    if (!config.digipartUrl || !config.clientId || !config.clientSecret) { return null }
    return await $fetch<any>(String(config.digipartUrl).replace(/\/+$/, '') + '/api/storefront/creator-visit.php', {
      method: 'POST', query: { IdMarketPlace: String(config.idMarketPlace) }, body: new URLSearchParams(fields).toString(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Client-Id': String(config.clientId), 'X-Client-Secret': String(config.clientSecret) }, retry: 0, timeout: 8000,
    })
  } catch { return null }
}

/** The creator whose link brought this visitor ('' for none). */
export function creatorRef(event: H3Event): string {
  const value = getCookie(event, REF) || ''
  return SLUG.test(value) ? value : ''
}

/** The visitor arrived with `?c=<slug>`: the click is counted and remembered for as long as the shop says; with « the first link wins », an earlier creator is kept. */
export async function creatorClick(event: H3Event, slug: unknown, agreed: boolean): Promise<'kept' | 'waiting' | ''> {
  const asked = String(slug || '').toLowerCase()
  if (!SLUG.test(asked)) { return '' }
  const answer = await creatorVisit(event, asked, 0, agreed ? 'agreed' : 'asked')
  if (!answer || answer.Active !== true) { return '' }
  if (answer.Waiting === true) { return 'waiting' }   // the shop waits for the visitor's agreement to cookies: nothing was counted, nothing is kept
  const kept = creatorRef(event)
  if (answer.Attribution === 'first' && kept && kept !== asked) { return 'kept' }
  const days = Math.max(1, Math.min(365, Number(answer.CookieDays) || 30))
  setCookie(event, REF, asked, { path: '/', httpOnly: true, sameSite: 'lax', secure: getRequestProtocol(event, { xForwardedProto: true }) === 'https', maxAge: 60 * 60 * 24 * days })
  event.context.sfCreatorRef = asked
  await creatorBind(event)
  return 'kept'
}

/** The visitor refused the cookies: when the shop waits for their agreement, the creator kept for them is forgotten. */
export async function creatorForget(event: H3Event): Promise<boolean> {
  const kept = creatorRef(event)
  if (!kept) { return false }
  const answer = await creatorVisit(event, kept, 0, 'peek')
  if (answer && answer.Active === true && answer.Consent === false) { return false }   // « Toujours »: kept
  const secure = getRequestProtocol(event, { xForwardedProto: true }) === 'https'
  deleteCookie(event, REF, { path: '/', httpOnly: true, sameSite: 'lax', secure }); deleteCookie(event, REF_CART, { path: '/', httpOnly: true, sameSite: 'lax', secure })
  return true
}

/** Ties the visitor's cart to the creator who brought them: asked once per cart, after the cart changes and before a payment starts. Never fails the page. */
export async function creatorBind(event: H3Event): Promise<void> {
  const slug = String(event.context.sfCreatorRef || '') || creatorRef(event), id = cartId(event)
  if (!slug || id <= 0 || getCookie(event, REF_CART) === slug + ':' + id) { return }
  const answer = await creatorVisit(event, slug, id)
  if (answer?.Bound === true) { setCookie(event, REF_CART, slug + ':' + id, { path: '/', httpOnly: true, sameSite: 'lax', secure: getRequestProtocol(event, { xForwardedProto: true }) === 'https', maxAge: 60 * 60 * 24 * 30 }) }
}

/** What the signed-in creator sees of their sales (api/creator/sales): link, code, figures; null when the commission is off. `link`: the address the QR code draws. */
export async function creatorSales(event: H3Event, link: string) {
  const answer = await creatorCall(event, 'sales', { method: 'GET', query: /^https?:\/\//.test(link) ? { Link: link } : {} })
  const raw = answer.status === 200 ? answer.data : null
  if (!raw || raw.Active !== true) { return null }
  const money = (value: unknown) => Math.round((Number(value) || 0) * 100) / 100
  const qr = String(raw.QrSvg || '')
  return {
    Slug: SLUG.test(String(raw.Slug)) ? String(raw.Slug) : '', Rate: money(raw.Rate), CookieDays: Number(raw.CookieDays) || 30, ValidationDays: Number(raw.ValidationDays) || 0,
    Code: raw.PromoCode && /^[A-Za-z0-9_-]{1,100}$/.test(String(raw.PromoCode.Code)) ? { Code: String(raw.PromoCode.Code), Percent: raw.PromoCode.Percent === null ? null : money(raw.PromoCode.Percent) } : null,
    Qr: /^<svg[^>]*>(?:\s*<\/?(?:g|rect|desc|title)\b[^>]*>|[^<]*)*<\/svg>\s*$/.test(qr) && !/\son\w+=|javascript:/i.test(qr) ? qr : '',
    ShowSales: raw.ShowSales === true,
    Month: { Clicks: Number(raw.Last30Days?.Clicks) || 0, Orders: Number(raw.Last30Days?.Orders) || 0, Sales: money(raw.Last30Days?.SalesTaxExcl) },
    Commissions: { Pending: money(raw.Commissions?.Pending), Validated: money(raw.Commissions?.Validated), Paid: money(raw.Commissions?.Paid) },
    Sales: (Array.isArray(raw.Sales) ? raw.Sales : []).slice(0, 50).map((sale: any) => ({ Date: line(sale?.Date, 10), Kind: sale?.Kind === 'adjustment' ? 'adjustment' : 'sale', Source: sale?.Source === 'code' ? 'code' : 'link',
      Amount: money(sale?.AmountTaxExcl), Rate: money(sale?.Rate), Commission: money(sale?.Commission), Status: ['pending', 'validated', 'paid', 'cancelled', 'excluded'].includes(String(sale?.Status)) ? String(sale.Status) : 'pending' })),
    Payments: (Array.isArray(raw.Payments) ? raw.Payments : []).slice(0, 50).map((p: any) => ({ Date: line(p?.Date, 10), Amount: money(p?.Amount), Reference: line(p?.Reference, 120) })),
  }
}
