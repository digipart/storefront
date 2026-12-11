// A visitor who arrives with a creator's link (`?c=<slug>`, on any page) is remembered: the site tells its server once per visit (server/api/storefront/creator-visit.post.ts), which counts the click
// and keeps the creator for the commission of the module « Créateurs ». When the shop waits for the agreement to cookies (setting « Mémoire du lien »), the link is held in this page only, written
// nowhere, until the visitor allows marketing cookies in the banner; a refusal drops it. Nothing is asked without `?c=`.
export default defineNuxtPlugin((nuxtApp) => {
  const { consent, banner } = useConsent()
  const allowed = () => !banner.value || (consent.value.decided && consent.value.marketing)
  let held = ''   // the link of this visit, waiting for the visitor's answer to the banner
  const told = () => { try { return sessionStorage.getItem('sf-c') || '' } catch { return '' } }
  const send = async (slug: string) => {
    if (allowed() && told() === slug) { return }
    try {
      const answer = await $fetch<any>('/api/storefront/creator-visit', { method: 'POST', body: { c: slug, ok: allowed() } })
      if (answer?.Waiting) { held = slug; return }
      held = ''
      if (answer?.Kept) { try { sessionStorage.setItem('sf-c', slug) } catch { /* private mode: told at each arrival */ } }
    } catch { /* the page goes on */ }
  }
  const tell = (value: unknown) => {
    const slug = String(Array.isArray(value) ? value[0] : value || '').toLowerCase()
    if (/^[a-z0-9][a-z0-9-]{0,69}$/.test(slug)) { send(slug) }
  }
  const refused = () => banner.value && consent.value.decided && !consent.value.marketing
  const forget = () => {
    held = ''
    if (!told()) { return }
    // the page may start again right after a refusal: the request outlives it, and is asked again until it went through
    $fetch('/api/storefront/creator-visit', { method: 'POST', body: { forget: true }, keepalive: true })
      .then(() => { try { sessionStorage.removeItem('sf-c') } catch { /* private mode */ } }).catch(() => {})
  }
  nuxtApp.hook('app:mounted', () => { if (refused()) { forget() } tell(useRoute().query.c) })
  useRouter().afterEach((to, from) => { if (to.query.c && to.query.c !== from.query.c) { tell(to.query.c) } })
  // the visitor answers the banner: the link held is told, or dropped
  watch(() => [consent.value.decided, consent.value.marketing, banner.value], () => { if (refused()) { forget() } else if (held && allowed()) { send(held) } })
})
