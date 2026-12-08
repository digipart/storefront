<script setup lang="ts">
// The page after a payment. Digipart makes the order when the payment provider confirms the payment, a few seconds after the customer comes back: the page asks a few times, then says the
// confirmation comes by e-mail. It never shows an older order as the new one (it knows the newest order the customer had before paying).
const site = inject<Ref<any>>('sfSite')!
const w = useWords()
const { load } = useCart()
const track = useTrack()
const lang = computed(() => site.value?.Route?.LanguageIsoCode || 'fr')
const order = ref<any>(null)
const waiting = ref(true)
const pickup = ref<{ Name: string, Address: string } | null>(null)   // the shop the order is picked up in (kept by the order page)
onMounted(async () => {
  try { const kept = JSON.parse(sessionStorage.getItem('sf-order-pickup') || 'null'); pickup.value = kept && typeof kept.Name === 'string' && kept.Name ? { Name: kept.Name.slice(0, 120), Address: String(kept.Address || '').slice(0, 300) } : null } catch { pickup.value = null }
  let before: string | null = null
  // back from Alma's payment page: the id of the payment is in the address; Digipart checks it with Alma before making the order
  const pid = new URLSearchParams(location.search).get('pid') || ''
  const alma = /^payment_[A-Za-z0-9]{6,60}$/.test(pid) ? { pid } : {}
  try { before = sessionStorage.getItem('sf-order-before') } catch { /* no order number then */ }
  for (let attempt = 0; before !== null && attempt < 8 && !order.value; attempt++) {
    try { order.value = (await $fetch<any>('/api/storefront/order', { query: { lang: lang.value, after: before, ...alma } })).Order } catch { break }
    if (!order.value) { await new Promise(resolve => setTimeout(resolve, 2500)) }
  }
  if (order.value) { try { sessionStorage.removeItem('sf-order-before'); sessionStorage.removeItem('sf-order-pickup') } catch { /* nothing to clean */ } }
  if (order.value) { track.purchase(order.value) }
  waiting.value = false
  load()   // the paid cart is replaced by an empty one
})
</script>

<template>
  <div class="sf-thanks">
    <h1>{{ w('Merci pour votre commande') }}</h1>
    <p v-if="waiting" aria-live="polite">{{ w('Nous enregistrons votre paiement…') }}</p>
    <template v-else-if="order">
      <p>{{ w('Votre commande est enregistrée. Un e-mail de confirmation vous est envoyé.') }}</p>
      <div class="sf-thanks-box">
        <div><strong>{{ w('Commande n° {a}', { a: order.Id }) }}</strong><strong>{{ money(order.Total, order.Currency, lang) }}</strong></div>
        <div v-if="order.Date"><span>{{ w('Date') }}</span><span>{{ order.Date }}</span></div>
        <div v-if="order.State"><span>{{ w('État') }}</span><span>{{ order.State }}</span></div>
        <div v-if="pickup"><span>{{ w('Retrait en boutique') }}</span><span>{{ pickup.Name }}<template v-if="pickup.Address"> · {{ pickup.Address }}</template></span></div>
      </div>
    </template>
    <p v-else aria-live="polite">{{ w('Votre paiement est en cours de validation. Vous recevrez un e-mail de confirmation dès qu\'il sera accepté.') }}</p>
    <a :href="site?.Route?.Prefix || '/'" class="sf-btn">{{ w('Continuer mes achats') }}</a>
  </div>
</template>
