<script setup lang="ts">
// HTML written in the content editor of Digipart (cleaned by PageHtml), with its blocks « Produits » drawn as product cards.
const props = defineProps<{ html: string, products?: Record<number, any> }>()
const BLOCK = /<div data-products="([\d,]+)"(?: class="([^"]*)")?><\/div>/g
const parts = computed(() => {
  const html = String(props.html || ''), out: any[] = []
  let at = 0
  for (const found of html.matchAll(BLOCK)) {
    if (found.index! > at) { out.push({ html: html.slice(at, found.index) }) }
    const list = found[1]!.split(',').map(id => props.products?.[Number(id)]).filter(Boolean)
    if (list.length) { out.push({ products: list, cls: String(found[2] || 'sf-b sf-b-products') }) }
    at = found.index! + found[0].length
  }
  if (at < html.length) { out.push({ html: html.slice(at) }) }
  return out
})
</script>

<template>
  <!-- eslint-disable vue/no-v-html : the HTML is cleaned by Digipart (an allow-list of tags) when it is saved and again when the API gives it -->
  <div v-if="parts.length === 1 && parts[0].html" class="sf-rte" v-html="parts[0].html" />
  <div v-else class="sf-rte">
    <template v-for="(part, i) in parts" :key="i">
      <div v-if="part.products" :class="part.cls"><SfProductCard v-for="p in part.products" :key="p.Id" :product="p" images="hover" /></div>
      <div v-else class="sf-rte-part" v-html="part.html" />
    </template>
  </div>
</template>
