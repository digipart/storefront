// « Cet avis vous a-t-il été utile ? »: {IdReview, Vote: 1 | -1}. Digipart (api/review/vote.php, the API every front uses) keeps one vote per visit: the same vote again takes it back.
const hits = new Map<string, number[]>()

export default defineEventHandler(async (event) => {
  sameSiteOnly(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const body = await readBody(event)
  const id = Math.floor(Number(body?.IdReview) || 0), vote = Number(body?.Vote) === 1 ? 1 : -1
  if (id < 1) { return { Done: false } }
  const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown', now = Date.now()
  const recent = (hits.get(ip) || []).filter(at => now - at < 60 * 1000)
  if (recent.length >= 30) { return { Done: false } }
  hits.set(ip, [...recent, now])
  if (hits.size > 5000) { hits.delete(hits.keys().next().value as string) }
  const answer = await cartCall(event, 'POST', 'review/vote', { IdReview: id, VoteType: vote, IPAddress: ip, Fingerprint: tryOnVisit(event) })
  if (answer?.status !== 'success') { return { Done: false } }
  return { Done: true, Up: Number(answer.ThumbsUp) || 0, Down: Number(answer.ThumbsDown) || 0, Vote: answer.action === 'removed' ? 0 : (Number(answer.VoteType) === 1 ? 1 : -1) }
})
