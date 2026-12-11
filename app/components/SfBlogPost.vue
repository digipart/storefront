<script setup lang="ts">
// One article of the blog: its category, its title, its author and date, its cover, its text, its tags, the products it talks about, and other articles to read.
const props = defineProps<{ post: any, settings?: any, texts?: any }>()
const w = useWords()
const site = inject<Ref<any>>('sfSite')!
const s = computed(() => props.settings || {})
const related = computed(() => (props.post.Related || []).slice(0, Math.max(1, Math.min(6, Number(s.value.RelatedCount) || 3))))
const when = (value: string) => { try { return new Intl.DateTimeFormat(site.value?.Route?.LanguageIsoCode || 'fr', { dateStyle: 'long' }).format(new Date(value + 'T12:00:00')) } catch { return value } }
</script>

<template>
  <article class="sf-blog-post">
    <nav class="sf-crumb"><a :href="post.BlogUrl">{{ w('Le blog') }}</a><template v-if="post.Category"> · <a :href="post.Category.Url">{{ post.Category.Title }}</a></template></nav>
    <h1 class="sf-h sf-blog-post-title">{{ post.Title }}</h1>
    <p v-if="s.ShowExcerpt !== false && post.Excerpt" class="sf-blog-post-lead">{{ post.Excerpt }}</p>
    <p class="sf-muted"><template v-if="post.Author">{{ w('Par {a}', { a: post.Author }) }} · </template><time v-if="post.Date" :datetime="post.Date">{{ when(post.Date) }}</time></p>
    <img v-if="s.ShowCover !== false && post.Cover" :src="post.Cover" alt="" class="sf-blog-post-cover" fetchpriority="high" decoding="async">
    <SfRich class="sf-blog-post-text" :html="post.Content" :products="post.RichProducts" />
    <nav v-if="s.ShowTags !== false && post.Tags?.length" class="sf-blog-tags" :aria-label="w('Étiquettes')"><a v-for="g in post.Tags" :key="g.Slug" :href="g.Url">#{{ g.Title }}</a></nav>
    <section v-if="s.ShowProducts !== false && post.Products?.length" class="sf-blog-post-products">
      <h2 class="sf-h">{{ w('Les pièces de l\'article') }}</h2>
      <div class="sf-blog-products"><SfProductCard v-for="p in post.Products" :key="p.Id" :product="p" images="hover" /></div>
    </section>
    <section v-if="s.ShowRelated !== false && related.length" class="sf-blog-post-related" :class="{ 'is-page': s.RelatedWidth === 'page', 'is-full': s.RelatedWidth === 'full' }">
      <h2 class="sf-h">{{ w('À lire aussi') }}</h2>
      <div class="sf-blog-grid" :style="{ '--cols': Math.max(1, Math.min(4, Number(s.RelatedColumns) || 3)) }"><SfBlogCard v-for="r in related" :key="r.Id" :post="r" /></div>
    </section>
  </article>
</template>
