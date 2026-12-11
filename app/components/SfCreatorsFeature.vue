<script setup lang="ts">
// The section « Créateurs » (cards or round photos, in a grid or a row that scrolls) and the block « Porté par » of a product page (`block`: small round photos under a title).
// `product`: only the creators who show this product. Nothing is drawn when there is none.
const props = defineProps<{ settings?: any, texts?: any, product?: number, block?: boolean }>()
const w = useWords()
const s = computed(() => props.settings || {})
const count = Math.max(1, Math.min(12, Number(props.settings?.Count) || 4))
const product = props.product && (props.block || props.settings?.Source === 'product') ? props.product : 0
const { data } = await useFetch<any>('/api/storefront/creators', { query: { product: product || undefined, limit: count }, key: 'sf-creators-' + product + '-' + count, dedupe: 'defer' })   // defer: two sections asking the same list share one request
const creators = computed<any[]>(() => data.value?.Creators || [])
const circles = computed(() => props.block || s.value.Look === 'circles')
</script>

<template>
  <div v-if="creators.length && block" class="sf-worn-by">
    <p class="sf-worn-by-title">{{ texts?.Title || w('Porté par') }}</p>
    <div class="sf-worn-by-list">
      <a v-for="creator in creators" :key="creator.Id" :href="creator.Url" :title="creator.Name">
        <span class="sf-creator-avatar is-small"><img v-if="creator.Avatar" :src="creator.Avatar" :alt="s.ShowName === false ? creator.Name : ''" loading="lazy" decoding="async"><i v-else aria-hidden="true">{{ creator.Name.slice(0, 1) }}</i></span>
        <span v-if="s.ShowName !== false">{{ creator.Name }}</span>
      </a>
    </div>
  </div>
  <div v-else-if="creators.length" class="sf-creators-feature">
    <div class="sf-creators-grid" :class="{ 'is-row': s.Layout === 'carousel', 'is-circles': circles }" :style="{ '--cols': Math.max(2, Math.min(6, Number(s.Columns) || 4)) }">
      <template v-if="circles">
        <a v-for="creator in creators" :key="creator.Id" :href="creator.Url" class="sf-creator-card is-circle">
          <span class="sf-creator-avatar"><img v-if="creator.Avatar" :src="creator.Avatar" alt="" loading="lazy" decoding="async"><i v-else aria-hidden="true">{{ creator.Name.slice(0, 1) }}</i></span>
          <strong>{{ creator.Name }}</strong>
          <span v-if="s.ShowTagline !== false && creator.Tagline" class="sf-muted">{{ creator.Tagline }}</span>
        </a>
      </template>
      <template v-else><SfCreatorCard v-for="creator in creators" :key="creator.Id" :creator="s.ShowTagline === false ? { ...creator, Tagline: '' } : creator" /></template>
    </div>
    <p v-if="s.ShowButton !== false" class="sf-creators-more"><a :href="data?.Url" class="sf-btn is-outline">{{ texts?.ButtonText || w('Tous les créateurs') }}</a></p>
  </div>
</template>
