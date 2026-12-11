// A photo the signed-in creator already has (avatar, banner, photo of a look), to adjust it again: `?u=<its address>`. Digipart checks it is theirs and reads it (api/creator/photo);
// this site never fetches the address itself. Answers the picture, 404 otherwise.
export default defineEventHandler(async (event) => {
  sameSiteOnly(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const url = String(getQuery(event).u || '')
  const photo = /^https?:\/\/[^\s"'<>]{1,500}$/.test(url) ? await creatorPhoto(event, url) : null
  if (!photo) { throw createError({ statusCode: 404, statusMessage: 'Not found' }) }
  setResponseHeader(event, 'Content-Type', photo.type)
  setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
  return photo.bytes
})
