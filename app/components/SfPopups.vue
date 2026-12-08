<script setup lang="ts">
// The popups of Digipart (Marketing > Popups) on the site: Digipart's own loader draws them, asked to this site (server/api/storefront/popup/[...path].ts), never to Digipart from the browser.
// Each change of page asks again which popups it shows; a code won in a popup goes on the cart of the visit.
const site = inject<Ref<any>>('sfSite')!
const shownProduct = useState<number>('sf-view-product', () => 0)   // the product of the page (SfView.vue): the « similar products » of a popup follow it
const { cart, load, loaded } = useCart()
const route = useRoute()
const BASE = '/api/storefront/popup'
const lang = () => String(site.value?.Route?.LanguageIsoCode || 'fr').slice(0, 2)
// the loader looks for the cart in `ID_CART`: the site keeps the real one out of reach of scripts, so only « there is a cart » is said (the server puts the code on the cart of the visit)
const sayCart = () => { try { if (cart.value.Count > 0) { localStorage.setItem('ID_CART', 'visit') } else { localStorage.removeItem('ID_CART') } } catch { /* a code won waits */ } }
const applied = () => { load() }
let ready = false
onMounted(() => {
  sayCart()
  const tag = document.createElement('script')
  tag.async = true
  tag.src = BASE + '/embed/js/popup-loader.js'
  tag.setAttribute('data-api-base', BASE)
  tag.setAttribute('data-marketplace-id', String(site.value?.IdMarketPlace || ''))
  tag.setAttribute('data-lang', lang())
  if (loaded.value && cart.value.Currency) { tag.setAttribute('data-currency', cart.value.Currency) }
  if (shownProduct.value) { tag.setAttribute('data-product-id', String(shownProduct.value)) }
  tag.onload = () => { ready = true }
  document.head.appendChild(tag)
  document.addEventListener('digipart:promo-applied', applied)
})
onBeforeUnmount(() => document.removeEventListener('digipart:promo-applied', applied))
watch(() => route.fullPath, () => {
  // the new page settles first (its address, its language), then its popups are asked
  setTimeout(() => { if (ready) { (window as any).DigipartPopup?.refresh?.({ lang: lang(), ...(loaded.value && cart.value.Currency ? { currency: cart.value.Currency } : {}), productId: shownProduct.value || null }) } }, 300)
})
watch(() => [cart.value.Count, cart.value.ToPay], () => { sayCart(); if (ready) { document.dispatchEvent(new CustomEvent('digipart:cart-updated')) } })
</script>

<template><span hidden /></template>
