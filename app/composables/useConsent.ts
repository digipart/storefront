// What the visitor allows the site to load: audience measurement (Google Analytics, Hotjar) and marketing (Meta, Klaviyo). Kept six months in a cookie of the site (`sf_consent`), read in the
// browser only: the HTML of a page is the same for every visitor. The banner (SfConsent.vue) asks when the shop set a tracker and kept its banner (Digipart: Préférences > Suivi marketing et cookies).
export interface SfConsent { decided: boolean, analytics: boolean, marketing: boolean }
const COOKIE = 'sf_consent'

export function useConsent() {
  const consent = useState<SfConsent>('sf-consent', () => ({ decided: false, analytics: false, marketing: false }))
  const open = useState<boolean>('sf-consent-open', () => false)
  // the trackers of the site, set by app.vue (`Tracking` of the site; none in a theme preview)
  const tracking = useState<any>('sf-tracking', () => null)
  const banner = computed(() => !!tracking.value && tracking.value.ConsentBanner !== false)
  // without the banner the shop asks with its own tool (in Tag Manager): the tools are loaded at once
  const analytics = computed(() => !!tracking.value && (!banner.value || consent.value.analytics))
  const marketing = computed(() => !!tracking.value && (!banner.value || consent.value.marketing))

  function read() {
    const found = /(?:^|; )sf_consent=v1\.([01])\.([01])(?:;|$)/.exec(document.cookie)
    if (found) { consent.value = { decided: true, analytics: found[1] === '1', marketing: found[2] === '1' } }
  }
  function save(allowAnalytics: boolean, allowMarketing: boolean) {
    const withdrawn = (consent.value.analytics && !allowAnalytics) || (consent.value.marketing && !allowMarketing)
    document.cookie = COOKIE + '=v1.' + (allowAnalytics ? 1 : 0) + '.' + (allowMarketing ? 1 : 0) + '; path=/; max-age=' + 60 * 60 * 24 * 182 + '; samesite=lax' + (location.protocol === 'https:' ? '; secure' : '')
    consent.value = { decided: true, analytics: allowAnalytics, marketing: allowMarketing }
    open.value = false
    if (withdrawn) { location.reload() }   // a tool already loaded cannot be unloaded: the page starts again without it
  }
  return { consent, open, tracking, banner, analytics, marketing, read, save }
}
