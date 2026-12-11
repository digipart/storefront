// The creator who is signed in on this site (cookie `sf_creator`), for the page « Mon espace créateur »: {Creator, Products} or {Creator: null}. Never kept, never the token.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { lang, prefix } = langOf(event)
  if (!creatorToken(event)) { return { Creator: null, Products: {} } }
  const [answer, site] = await Promise.all([creatorCall(event, 'me', { method: 'GET' }), digipart(event, '').catch(() => null)])
  const mine = answer.status === 200 ? await creatorMine(event, answer.data, lang, prefix, site?.PriceBaseType || 'retail') : null
  return mine || { Creator: null, Products: {}, Error: answer.status === 401 ? '' : creatorError(answer) }
})
