<script setup lang="ts">
// One article of the blog as a card: its cover, its category, its title, its lead, its date.
defineProps<{ post: any, excerpt?: boolean, date?: boolean, category?: boolean, ratio?: string, eager?: boolean }>()
const site = inject<Ref<any>>('sfSite')!
const when = (value: string) => { try { return new Intl.DateTimeFormat(site.value?.Route?.LanguageIsoCode || 'fr', { dateStyle: 'long' }).format(new Date(value + 'T12:00:00')) } catch { return value } }
</script>

<template>
  <article class="sf-blog-card">
    <a :href="post.Url" class="sf-blog-pic" :style="{ aspectRatio: ratio || '4 / 3' }" tabindex="-1" aria-hidden="true">
      <img v-if="post.Cover" :src="post.Cover" alt="" :loading="eager ? 'eager' : 'lazy'" decoding="async">
    </a>
    <a v-if="category !== false && post.Category" :href="post.Category.Url" class="sf-blog-cat">{{ post.Category.Title }}</a>
    <h3 class="sf-blog-title"><a :href="post.Url">{{ post.Title }}</a></h3>
    <p v-if="excerpt !== false && post.Excerpt" class="sf-blog-excerpt">{{ post.Excerpt }}</p>
    <time v-if="date !== false && post.Date" :datetime="post.Date" class="sf-muted">{{ when(post.Date) }}</time>
  </article>
</template>
