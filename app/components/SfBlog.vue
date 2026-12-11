<script setup lang="ts">
// The blog of the shop (/blog, /blog/categorie/<adresse>, /blog/tag/<adresse>): its title, its categories and tags as links, the articles (the first one large, when the section asks for it), the pages.
const props = defineProps<{ blog: any, settings?: any, texts?: any }>()
const w = useWords()
const s = computed(() => props.settings || {})
const t = computed(() => props.texts || {})
const columns = computed(() => Math.max(1, Math.min(4, Number(s.value.Columns) || 3)))
const lead = computed(() => (s.value.FirstLarge !== false && props.blog.Page === 1 && !props.blog.Category && !props.blog.Tag ? props.blog.Posts[0] || null : null))
const rest = computed(() => (lead.value ? props.blog.Posts.slice(1) : props.blog.Posts))
const base = computed(() => (props.blog.Tag ? props.blog.Tag.Url : props.blog.Category ? props.blog.Category.Url : props.blog.Url))
const pageUrl = (n: number) => base.value + (n > 1 ? '?page=' + n : '')
</script>

<template>
  <div class="sf-blog">
    <header class="sf-blog-head">
      <h1 class="sf-h">{{ blog.Tag ? '#' + blog.Tag.Title : blog.Category ? blog.Category.Title : (t.Title || w('Le blog')) }}</h1>
      <p v-if="!blog.Category && !blog.Tag && t.Text" class="sf-muted">{{ t.Text }}</p>
      <nav v-if="s.ShowCategories !== false && blog.Categories.length > 1" class="sf-blog-cats" :aria-label="w('Catégories du blog')">
        <a :href="blog.Url" :aria-current="!blog.Category && !blog.Tag ? 'page' : undefined">{{ w('Tout') }}</a>
        <a v-for="c in blog.Categories" :key="c.Slug" :href="c.Url" :aria-current="blog.Category?.Slug === c.Slug ? 'page' : undefined">{{ c.Title }}</a>
      </nav>
      <nav v-if="s.ShowTags !== false && blog.Tags?.length" class="sf-blog-tags" :aria-label="w('Étiquettes du blog')">
        <a v-for="g in blog.Tags" :key="g.Slug" :href="g.Url" :aria-current="blog.Tag?.Slug === g.Slug ? 'page' : undefined">#{{ g.Title }}</a>
      </nav>
    </header>
    <p v-if="!blog.Posts.length" class="sf-muted">{{ w('Aucun article pour le moment.') }}</p>
    <article v-if="lead" class="sf-blog-lead">
      <a :href="lead.Url" class="sf-blog-pic" tabindex="-1" aria-hidden="true"><img v-if="lead.Cover" :src="lead.Cover" alt="" fetchpriority="high" decoding="async"></a>
      <div>
        <a v-if="lead.Category" :href="lead.Category.Url" class="sf-blog-cat">{{ lead.Category.Title }}</a>
        <h2 class="sf-blog-title"><a :href="lead.Url">{{ lead.Title }}</a></h2>
        <p v-if="lead.Excerpt" class="sf-blog-excerpt">{{ lead.Excerpt }}</p>
        <a :href="lead.Url" class="sf-blog-more">{{ w('Lire l\'article') }}</a>
      </div>
    </article>
    <div class="sf-blog-grid" :style="{ '--cols': columns }">
      <SfBlogCard v-for="(post, i) in rest" :key="post.Id" :post="post" :excerpt="s.ShowExcerpt !== false" :date="s.ShowDate !== false" :eager="i < columns" />
    </div>
    <nav v-if="blog.Pages > 1" class="sf-blog-pages" :aria-label="w('Pages')">
      <a v-if="blog.Page > 1" :href="pageUrl(blog.Page - 1)" rel="prev">← {{ w('Précédent') }}</a>
      <span>{{ w('Page {a}', { a: blog.Page }) }} / {{ blog.Pages }}</span>
      <a v-if="blog.Page < blog.Pages" :href="pageUrl(blog.Page + 1)" rel="next">{{ w('Suivant') }} →</a>
    </nav>
  </div>
</template>
