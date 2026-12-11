// A visitor arrived with a creator's link (`?c=<slug>`, app/plugins/creator-link.client.ts): the click is counted and the creator remembered in a cookie the page cannot read.
// {c, ok} — ok: the visitor allowed marketing cookies, or the site has no cookie banner. Answers {Kept, Waiting}: Waiting when the shop waits for that agreement (nothing counted, nothing kept).
// {forget: true}: the visitor refused the cookies, the creator kept for them is dropped. Answers {Forgotten}.
export default defineEventHandler(async (event) => {
  sameSiteOnly(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const body = await readBody(event)
  if (body?.forget === true) { return { Forgotten: await creatorForget(event) } }
  const done = await creatorClick(event, body?.c, body?.ok === true)
  return { Kept: done === 'kept', Waiting: done === 'waiting' }
})
