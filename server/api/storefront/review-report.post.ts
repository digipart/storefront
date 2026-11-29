// « Signaler ce contenu »: {IdReview, Reason}. Digipart (api/review/report.php) keeps one report per visit; the shop sees them on the review.
const REASONS = ['offensive', 'false', 'personal', 'spam', 'other']
const hits = new Map<string, number[]>()

export default defineEventHandler(async (event) => {
  sameSiteOnly(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const body = await readBody(event)
  const id = Math.floor(Number(body?.IdReview) || 0), reason = REASONS.includes(String(body?.Reason)) ? String(body.Reason) : 'other'
  if (id < 1) { return { Done: false } }
  const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown', now = Date.now()
  const recent = (hits.get(ip) || []).filter(at => now - at < 10 * 60 * 1000)
  if (recent.length >= 10) { return { Done: false } }
  hits.set(ip, [...recent, now])
  if (hits.size > 5000) { hits.delete(hits.keys().next().value as string) }
  const answer = await cartCall(event, 'POST', 'review/report', { IdReview: id, Reason: reason, Fingerprint: tryOnVisit(event) })
  return { Done: answer?.status === 'success' }
})
