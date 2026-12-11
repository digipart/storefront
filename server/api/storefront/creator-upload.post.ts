// A photo or a video a creator sends from the site: multipart {File}. It is checked (kind, size) and relayed to api/creator/upload of Digipart, which stores it (a photo becomes a WebP of the media
// library); nothing is written here. Answers {Url, MediaType} or {Error}.
const PHOTO = 20 * 1024 * 1024, VIDEO = 100 * 1024 * 1024
const KINDS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' }

export default defineEventHandler(async (event) => {
  sameSiteOnly(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (!creatorToken(event)) { return { Error: 'Reconnectez-vous pour continuer.' } }
  if (Number(getRequestHeader(event, 'content-length') || 0) > VIDEO + 1024 * 1024) { return { Error: 'Cette vidéo est trop lourde.' } }
  const parts = await readMultipartFormData(event).catch(() => null) || []
  const file = parts.find(p => p.name === 'File' && p.filename !== undefined)
  const kind = KINDS[String(file?.type)]
  if (!file || !kind || file.data.length === 0) { return { Error: 'Envoyez une photo JPEG, PNG ou WebP (20 Mo au plus), ou une vidéo MP4, MOV ou WebM.' } }
  const video = String(file.type).startsWith('video/')
  if (file.data.length > (video ? VIDEO : PHOTO)) { return { Error: video ? 'Cette vidéo est trop lourde.' : 'Envoyez une photo JPEG, PNG ou WebP (20 Mo au plus), ou une vidéo MP4, MOV ou WebM.' } }
  const form = new FormData()
  const name = String(file.filename || 'file').replace(/[^\p{L}\p{N} ._-]+/gu, '').slice(0, 80).replace(/\.[A-Za-z0-9]+$/, '') || 'file'
  form.append('File', new Blob([new Uint8Array(file.data)], { type: String(file.type) }), name + '.' + kind)
  const answer = await creatorCall(event, 'upload', { form, timeout: 280000 })
  const url = String(answer.data?.Url || '')
  if (answer.status !== 200 || !/^https?:\/\/[^\s"'<>]+$/.test(url)) { return { Error: creatorError(answer) || 'Cette action n\'a pas pu être faite.' } }
  return { Url: url, MediaType: answer.data.MediaType === 'video' ? 'video' : 'image', Error: '' }
})
