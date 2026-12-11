// What a creator does on the site: {Action: 'login' | 'logout' | 'forgot' | 'password' | 'change-password' | 'profile' | 'look-add' | 'look-update' | 'look-delete' | 'look-order' | 'picks' | 'apply', …}.
// Every change goes to api/creator/* of Digipart (the same routes as the creator space). Answers {Creator, Products, Error, Note}.
const str = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '')
const list = (value: unknown, max: number) => (Array.isArray(value) ? value.slice(0, max) : [])
const number = (value: unknown) => Math.max(0, Math.floor(Number(value) || 0))
const pin = (value: unknown) => (value === null || value === undefined || value === '' || !Number.isFinite(Number(value)) ? null : Math.max(0, Math.min(100, Math.round(Number(value) * 10) / 10)))
const socials = (value: unknown) => list(value, 12).map((s: any) => ({ Network: str(s?.Network, 30), Url: str(s?.Url, 300).trim() }))
const pinned = (value: unknown) => list(value, 30).map((p: any) => ({ IdProduct: number(p?.IdProduct), X: pin(p?.X), Y: pin(p?.Y) })).filter(p => p.IdProduct > 0)

export default defineEventHandler(async (event) => {
  sameSiteOnly(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { lang, prefix } = langOf(event)
  const body = await readBody(event).catch(() => null) || {}
  const action = String(body.Action || '')
  const site = await digipart(event, '').catch(() => null)
  const state = async (raw: any, error = '', note = '') => ({ ...(raw ? await creatorMine(event, raw, lang, prefix, site?.PriceBaseType || 'retail') : null) || { Creator: null, Products: {} }, Error: error, Note: note })
  const current = async (error = '', note = '') => { const me = creatorToken(event) ? await creatorCall(event, 'me', { method: 'GET' }) : { status: 401, data: null }; return state(me.status === 200 ? me.data : null, error, note) }
  // a sign-in answers the token with the profile
  const enter = async (answer: { status: number, data: any }, refused: string) => {
    if (answer.status !== 200 || !answer.data?.Token) { return state(null, answer.status === 401 ? refused : creatorError(answer)) }
    setCreatorToken(event, String(answer.data.Token), String(answer.data.ExpiresAt || ''))
    return state(answer.data.Creator)
  }

  if (action === 'logout') { setCreatorToken(event, ''); return state(null) }
  if (action === 'login') {
    if (!str(body.Email, 190).trim() || !str(body.Password, 200)) { return state(null, 'Indiquez votre e-mail et votre mot de passe.') }
    return enter(await creatorCall(event, 'login', { open: true, body: { Email: str(body.Email, 190).trim(), Password: str(body.Password, 200) } }), 'E-mail ou mot de passe incorrect. Après plusieurs essais, le compte est bloqué quelques minutes.')
  }
  if (action === 'forgot') {
    if (!str(body.Email, 190).trim()) { return state(null, 'Indiquez votre e-mail.') }
    const answer = await creatorCall(event, 'password-reset', { open: true, body: { Email: str(body.Email, 190).trim() } })
    return state(null, creatorError(answer), 'Si un compte existe avec cette adresse, un e-mail vient de partir avec un lien pour choisir un nouveau mot de passe.')
  }
  if (action === 'password') {
    return enter(await creatorCall(event, 'password', { open: true, body: { LinkToken: str(body.LinkToken, 200), Password: str(body.Password, 200), PasswordConfirm: str(body.PasswordConfirm, 200) } }), 'Ce lien n\'est plus valable : demandez-en un nouveau.')
  }
  if (action === 'apply') {
    if (str(body.Website, 200) !== '') { return state(null, '', 'Merci, votre demande est bien reçue.') }   // a field no person fills
    if (!str(body.DisplayName, 120).trim() || !str(body.Email, 190).trim()) { return state(null, 'Indiquez votre nom et votre e-mail.') }
    const answer = await creatorCall(event, 'apply', { open: true, body: { IdMarketPlace: Number(useRuntimeConfig(event).idMarketPlace) || 0, DisplayName: str(body.DisplayName, 120).trim(), Email: str(body.Email, 190).trim(),
      LanguageIsoCode: lang, Message: str(body.Message, 2000), Socials: socials(body.Socials), Website: '' } })
    return state(null, creatorError(answer), 'Merci, votre demande est bien reçue. Nous revenons vers vous par e-mail.')
  }

  if (!creatorToken(event)) { return state(null, 'Reconnectez-vous pour continuer.') }
  if (action === 'change-password') {
    const answer = await creatorCall(event, 'password', { body: { CurrentPassword: str(body.CurrentPassword, 200), Password: str(body.Password, 200), PasswordConfirm: str(body.PasswordConfirm, 200) } })
    if (answer.status !== 200 || !answer.data?.Token) { return current(creatorError(answer)) }
    setCreatorToken(event, String(answer.data.Token), String(answer.data.ExpiresAt || ''))
    return state(answer.data.Creator, '', 'Votre mot de passe est changé.')
  }
  let answer: { status: number, data: any }
  let note = ''
  if (action === 'profile') {
    const fields: Record<string, unknown> = {}
    if (typeof body.DisplayName === 'string') { fields.DisplayName = str(body.DisplayName, 120) }
    if (typeof body.AvatarUrl === 'string') { fields.AvatarUrl = str(body.AvatarUrl, 500) }
    if (body.Banner && typeof body.Banner === 'object') { fields.Banner = { ...(typeof body.Banner.ImageUrl === 'string' ? { ImageUrl: str(body.Banner.ImageUrl, 500) } : {}), ...(typeof body.Banner.VideoUrl === 'string' ? { VideoUrl: str(body.Banner.VideoUrl, 500) } : {}) } }
    if (Array.isArray(body.Socials)) { fields.Socials = socials(body.Socials) }
    if (Array.isArray(body.Texts)) { fields.Texts = list(body.Texts, 12).filter((t: any) => /^[a-z]{2,3}$/.test(String(t?.LanguageIsoCode))).map((t: any) => ({ LanguageIsoCode: String(t.LanguageIsoCode), Tagline: str(t.Tagline, 200), Bio: str(t.Bio, 4000) })) }
    if (body.Submit === true) { fields.Submit = true; note = 'Votre demande de mise en ligne est envoyée.' }
    answer = await creatorCall(event, 'me', { body: fields })
  } else if (action === 'look-add' || action === 'look-update') {
    answer = await creatorCall(event, 'looks', { body: { Action: action === 'look-add' ? 'add' : 'update', IdLook: number(body.IdLook), Caption: str(body.Caption, 500), Products: pinned(body.Products),
      ...(typeof body.MediaUrl === 'string' && body.MediaUrl ? { MediaUrl: str(body.MediaUrl, 500), MediaType: body.MediaType === 'video' ? 'video' : 'image' } : {}), ...(typeof body.PosterUrl === 'string' ? { PosterUrl: str(body.PosterUrl, 500) } : {}),
      ...(action === 'look-add' ? { RightsAccepted: body.RightsAccepted === true } : {}) } })
  } else if (action === 'look-delete') {
    answer = await creatorCall(event, 'looks', { body: { Action: 'delete', IdLook: number(body.IdLook) } })
  } else if (action === 'look-order') {
    answer = await creatorCall(event, 'looks', { body: { Action: 'order', IdLooks: list(body.IdLooks, 300).map(number).filter(n => n > 0) } })
  } else if (action === 'picks') {
    answer = await creatorCall(event, 'picks', { body: { ProductIds: list(body.ProductIds, 300).map(number).filter(n => n > 0) } })
  } else {
    return current('Cette action n\'a pas pu être faite.')
  }
  const error = creatorError(answer)
  return error ? current(error) : state(answer.data, '', note)
})
