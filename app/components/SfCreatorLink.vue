<script setup lang="ts">
// The signed-in creator's button on every page of the site: « Copier mon lien » copies the address of the page with their `?c=` (module « Créateurs », commission). In the browser only.
const site = inject<Ref<any>>('sfSite')!
const route = useRoute()
const w = useWords()
const slug = ref(''), copied = ref(false), closed = ref(false)
const KEY = 'sf-creator-slug'

onMounted(async () => {
  if (!/(?:^|; )sf_creator_on=1/.test(document.cookie)) { try { sessionStorage.removeItem(KEY) } catch { /* private mode */ } return }
  try { slug.value = sessionStorage.getItem(KEY) || '' } catch { /* private mode */ }
  if (slug.value) { return }
  try {
    const answer = await $fetch<any>('/api/storefront/creator-sales', { query: { lang: site.value?.Route?.LanguageIsoCode || 'fr', prefix: site.value?.Route?.Prefix || '' } })
    slug.value = answer.Sales?.Slug || ''
    if (slug.value) { try { sessionStorage.setItem(KEY, slug.value) } catch { /* private mode */ } }
  } catch { /* no button */ }
})
// not on the checkout, nor on the creator's own space (the link is in its panel)
const shown = computed(() => slug.value !== '' && !closed.value && !/\/(checkout|creators\/me)(\/|$)/.test(route.path))
async function copy() {
  const url = new URL(window.location.href)
  for (const name of [...url.searchParams.keys()]) { if (name !== 'c' && /^(utm_|fbclid|gclid|t$|preview|builder)/.test(name)) { url.searchParams.delete(name) } }
  url.searchParams.set('c', slug.value); url.hash = ''
  try { await navigator.clipboard.writeText(url.toString()); copied.value = true; setTimeout(() => { copied.value = false }, 1600) } catch { window.prompt(w('Mon lien à partager'), url.toString()) }
}
</script>

<template>
  <div v-if="shown" class="sf-creator-link">
    <button type="button" class="sf-creator-link-go" @click="copy">{{ w(copied ? 'Lien copié' : 'Copier mon lien') }}</button>
    <button type="button" class="sf-creator-link-x" :aria-label="w('Fermer')" @click="closed = true">✕</button>
  </div>
</template>
