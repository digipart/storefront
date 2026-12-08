// Loads the trackers of the site once the page is alive, as the visitor allows (app/composables/useConsent.ts), and tells them each change of page and who the customer is.
export default defineNuxtPlugin((nuxtApp) => {
  const { consent, tracking, banner, analytics, marketing, read } = useConsent()
  const customer = useState<any>('sf-customer', () => null)
  const apply = () => {
    if (!tracking.value) { return }
    tellConsent(banner.value, consent.value.decided, consent.value.analytics, consent.value.marketing)
    loadTrackers(tracking.value, analytics.value, marketing.value)
    identifyCustomer(customer.value)
  }
  nuxtApp.hook('app:mounted', () => {
    read()
    apply()
    watch([consent, tracking, customer], apply, { deep: true })
  })
  useRouter().afterEach((to, from) => { if (to.path !== from.path) { trackPage() } })
})
