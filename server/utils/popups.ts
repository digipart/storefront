import type { H3Event } from 'h3'

// The popups of Digipart (Marketing > Popups) on the site. Digipart's own loader draws them (embed/js/popup-loader.js: one renderer for every front); the browser asks THIS server for it and for
// what it needs (server/api/storefront/popup/[...path].ts), which asks api/popup of Digipart (untouched) for the sales channel of the site, with the customer of the visit.
const scripts = new Map<string, { at: number, body: string }>()
const hits = new Map<string, number[]>()

function root(event: H3Event): string {
  const config = useRuntimeConfig(event)
  return String(config.digipartUrl || config.localUrl || '').replace(/\/+$/, '')
}

/** A script of the loader, kept ten minutes. '' when Digipart did not give it. */
export async function popupScript(event: H3Event, file: string): Promise<string> {
  const base = root(event), hit = scripts.get(file)
  if (hit && Date.now() - hit.at < 600000) { return hit.body }
  if (!base) { return '' }
  try {
    const body = await $fetch<string>(base + '/' + file, { responseType: 'text', retry: 0, timeout: 8000 })
    if (typeof body !== 'string' || body.length < 50 || body.trimStart()[0] === '<') { return hit?.body || '' }   // an error page is not a script
    scripts.set(file, { at: Date.now(), body })
    return body
  } catch { return hit?.body || '' }
}

/** One call to api/popup (or the promo code of the cart) for this visitor; {status, data}: `data` null when Digipart did not answer with JSON. */
export async function popupCall(event: H3Event, method: 'GET' | 'POST', file: string, fields: Record<string, string>): Promise<{ status: number, data: any }> {
  const base = root(event)
  if (!base) { return { status: 502, data: null } }
  const full = { ...fields, IdMarketPlace: String(useRuntimeConfig(event).idMarketPlace) }
  const token = sessionToken(event)
  try {
    const answer = await $fetch.raw<string>(base + '/' + file, {
      method, responseType: 'text', retry: 0, timeout: 12000, ignoreResponseError: true,
      headers: { ...visitorHeaders(event), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      ...(method === 'GET' ? { query: full } : { body: new URLSearchParams(full).toString() }),
    })
    const raw = String(answer._data ?? ''), start = raw.search(/[[{]/)
    return { status: answer.status, data: start >= 0 ? JSON.parse(raw.slice(start)) : null }
  } catch { return { status: 502, data: null } }
}

/** At most `most` calls in `seconds` for a key (an address). */
export function popupAllowed(key: string, most: number, seconds: number): boolean {
  const now = Date.now(), list = (hits.get(key) || []).filter(at => now - at < seconds * 1000)
  if (list.length >= most) { hits.set(key, list); return false }
  list.push(now); hits.set(key, list)
  if (hits.size > 5000) { hits.delete(hits.keys().next().value as string) }
  return true
}
