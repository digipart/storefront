// Where an address the site does not know goes (Sites > Redirections of Digipart): {To, Code} or {To: ''}. Asked by the page after a 404 only.
export default defineEventHandler(async (event) => {
  const path = String(getQuery(event).path ?? '')
  if (!path.startsWith('/') || path.startsWith('//') || path.length > 600) { return { To: '', Code: 0 } }
  const answer = await digipart(event, 'redirect.php', { Path: path }).catch(() => null)
  const to = String(answer?.To || '')
  const ok = /^https?:\/\/[^\s]+$/.test(to) || (/^\/(?!\/)/.test(to) && !/\s/.test(to))
  return ok && to !== path ? { To: to, Code: Number(answer?.Code) === 302 ? 302 : 301 } : { To: '', Code: 0 }
})
