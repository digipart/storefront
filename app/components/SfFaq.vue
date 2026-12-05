<script setup lang="ts">
// The FAQ of the shop (Sites > FAQ of Digipart): its themes and their questions, each one opening its answer. Given (`topics`, the page /faq) or read for a section (`settings.Topic`: one theme, '' = all).
const props = defineProps<{ topics?: any[], settings?: any, title?: string }>()
const w = useWords()
const s = computed(() => props.settings || {})
const read = ref<any[] | null>(null)
if (!props.topics) {
  const topic = String(s.value.Topic || '')
  const { data } = await useFetch<any>('/api/storefront/faq', { query: { topic: topic || undefined }, key: 'sf-faq-' + topic })
  read.value = data.value?.Topics || []
}
const all = computed(() => props.topics || read.value || [])
const search = ref('')
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ')
const shown = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) { return all.value }
  return all.value.map(t => ({ ...t, Questions: t.Questions.filter((x: any) => (x.Question + ' ' + plain(x.Answer)).toLowerCase().includes(q)) })).filter(t => t.Questions.length)
})
const showTitles = computed(() => s.value.ShowTopics !== false && all.value.length > 1)
</script>

<template>
  <div class="sf-faq">
    <h1 v-if="title" class="sf-h">{{ title }}</h1>
    <label v-if="s.Search === true || (title && s.Search !== false)" class="sf-faq-search"><span class="sf-sr">{{ w('Rechercher une question') }}</span><input v-model="search" type="search" :placeholder="w('Rechercher une question')"></label>
    <nav v-if="showTitles && title" class="sf-blog-cats" :aria-label="w('Thèmes')"><a v-for="t in shown" :key="t.Id" :href="'#' + t.Id">{{ t.Title }}</a></nav>
    <p v-if="!shown.length" class="sf-muted">{{ search ? w('Aucune question ne correspond.') : w('Aucune question pour le moment.') }}</p>
    <section v-for="(t, ti) in shown" :id="t.Id" :key="t.Id" class="sf-faq-topic">
      <h2 v-if="showTitles" class="sf-faq-title">{{ t.Title }}</h2>
      <details v-for="(q, qi) in t.Questions" :key="q.Id" class="sf-acc" :open="s.OpenFirst === true && ti === 0 && qi === 0">
        <summary>{{ q.Question }}</summary>
        <!-- eslint-disable-next-line vue/no-v-html : cleaned by Digipart (an allow-list of tags) -->
        <div class="sf-rte" v-html="q.Answer" />
      </details>
    </section>
  </div>
</template>
