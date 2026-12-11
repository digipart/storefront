<script setup lang="ts">
// The section « Articles du blog »: the latest articles (all, one category, one tag, or those « À la une »), in a grid or a row that scrolls.
const props = defineProps<{ settings: any, texts?: any }>()
const w = useWords()
const site = inject<Ref<any>>('sfSite')!
const s = computed(() => props.settings || {})
const count = Math.max(1, Math.min(12, Number(props.settings?.Count) || 3))
const category = String(Number(props.settings?.IdCategory) || '')
const featured = props.settings?.Featured === true ? '1' : undefined
const tag = String(props.texts?.Tag || '').trim()
const { data } = await useFetch<any>('/api/storefront/blog', { query: { category: category || undefined, tag: tag || undefined, featured, limit: count }, key: 'sf-blog-posts-' + category + '-' + tag + '-' + (featured || '') + '-' + count })
const posts = computed(() => data.value?.Posts || [])
const blogUrl = computed(() => (site.value?.Route?.Prefix || '') + '/blog')
</script>

<template>
  <div v-if="posts.length" class="sf-blog-posts">
    <div class="sf-blog-grid" :class="{ 'is-row': s.Layout === 'carousel' }" :style="{ '--cols': Math.max(1, Math.min(4, Number(s.Columns) || 3)) }">
      <SfBlogCard v-for="post in posts" :key="post.Id" :post="post" :excerpt="s.ShowExcerpt !== false" :date="s.ShowDate !== false" :category="s.ShowCategory !== false" :ratio="s.Ratio === 'portrait' ? '3 / 4' : s.Ratio === 'square' ? '1 / 1' : '4 / 3'" />
    </div>
    <p v-if="s.ShowButton !== false" class="sf-blog-posts-more"><a :href="blogUrl" class="sf-btn is-outline">{{ texts?.ButtonText || w('Voir tous les articles') }}</a></p>
  </div>
</template>
