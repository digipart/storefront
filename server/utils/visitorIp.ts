import { isIP } from 'node:net'
import type { H3Event } from 'h3'

function clean(value: unknown): string {
  let ip = String(Array.isArray(value) ? value[0] : value ?? '').split(',')[0]!.trim()
  if (ip.startsWith('::ffff:')) { ip = ip.slice(7) }
  return isIP(ip) && ip !== '127.0.0.1' && ip !== '::1' ? ip : ''
}

/** The visitor's address from what the proxies in front of this server say, else the caller's; '' on a local call. */
export function readVisitorIp(event: H3Event): string {
  const headers = event.node.req.headers
  for (const value of [headers['cf-connecting-ip'], headers['x-real-ip'], headers['x-forwarded-for'], event.node.req.socket?.remoteAddress]) {
    const ip = clean(value)
    if (ip) { return ip }
  }
  return ''
}

/** The address of this visit (server/middleware/0.visitor-ip.ts). */
export function visitorIp(event: H3Event): string {
  return typeof event.context.visitorIp === 'string' ? event.context.visitorIp : readVisitorIp(event)
}

/** The header that tells Digipart whose request this is; {} when the address is not known. */
export function visitorHeaders(event: H3Event): Record<string, string> {
  const ip = visitorIp(event)
  return ip ? { 'X-Forwarded-For': ip } : {}
}
