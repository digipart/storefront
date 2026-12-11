<script setup lang="ts">
// All the lookbooks of the shop (address /lookbooks, or /lookbooks/<category>): one cover per lookbook, and the categories to filter them.
defineProps<{ lookbooks: { Url: string, Category: any, Categories: any[], Books: any[] } }>()
const w = useWords()
</script>

<template>
  <section class="sf-lookbooks">
    <header class="sf-lookbooks-head">
      <h1 class="sf-h">{{ lookbooks.Category?.Title || w('Lookbooks') }}</h1>
      <nav v-if="lookbooks.Categories.length" class="sf-blog-cats" :aria-label="w('Catégories des lookbooks')">
        <a :href="lookbooks.Url" :aria-current="!lookbooks.Category ? 'page' : undefined">{{ w('Tout') }}</a>
        <a v-for="c in lookbooks.Categories" :key="c.Slug" :href="c.Url" :aria-current="lookbooks.Category?.Slug === c.Slug ? 'page' : undefined">{{ c.Title }}</a>
      </nav>
    </header>
    <p v-if="!lookbooks.Books.length" class="sf-muted">{{ w('Aucun lookbook pour le moment.') }}</p>
    <ul v-else class="sf-lookbooks-grid">
      <li v-for="(b, i) in lookbooks.Books" :key="b.Id">
        <a :href="b.Url" class="sf-lookbooks-card">
          <span class="sf-lookbooks-pic"><img v-if="b.Cover" :src="b.Cover" alt="" :loading="i < 3 ? 'eager' : 'lazy'" decoding="async"></span>
          <span class="sf-lookbooks-name">{{ b.Title }}</span>
        </a>
      </li>
    </ul>
  </section>
</template>
