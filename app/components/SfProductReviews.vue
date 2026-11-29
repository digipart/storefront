<script setup lang="ts">
// « Avis sur le produit »: the note and how the stars spread (a click filters), the sort, the reviews with their answers, « utile » votes and a report link, « Voir plus »; « Donner mon avis » opens the side panel.
const props = defineProps<{ product: any, settings: any, texts: any }>()
const site = inject<Ref<any>>('sfSite')!
const w = useWords()
const { show: showPanel } = useCart()
const { customer } = useAccount()
const lang = computed(() => site.value?.Route?.LanguageIsoCode || '')
const s = computed(() => props.settings || {})
const per = computed(() => Math.max(2, Math.min(20, Number(s.value.PerPage) || 6)))
const sort = ref(['recent', 'helpful', 'best', 'worst'].includes(s.value.Sort) ? s.value.Sort : 'recent')
const ratings = ref<number[]>([])
const { data } = await useFetch<any>('/api/storefront/product-reviews', { query: { id: props.product.Id, sort: sort.value, limit: per.value, lang }, key: 'sf-previews-' + props.product.Id + '-' + sort.value + '-' + per.value })
const summary = computed(() => data.value || { Total: 0, Average: 0, Distribution: {}, Count: 0, Items: [], Form: {} })
const items = ref<any[]>([...(data.value?.Items || [])])
const count = ref(Number(data.value?.Count) || 0)
const loading = ref(false)
const open = ref(false), toast = ref(''), reporting = ref(0), reported = ref<number[]>([])
const votes = reactive<Record<number, number>>({})
const form = computed(() => summary.value.Form || {})

async function load(reset: boolean) {
  loading.value = true
  try {
    const got = await $fetch<any>('/api/storefront/product-reviews', { query: { id: props.product.Id, sort: sort.value, ratings: ratings.value.join(','), offset: reset ? 0 : items.value.length, limit: per.value, lang: lang.value } })
    items.value = reset ? got.Items : [...items.value, ...got.Items]
    count.value = Number(got.Count) || 0
  } catch { /* the list stays as it is */ } finally { loading.value = false }
}
function toggleRating(n: number) {
  ratings.value = ratings.value.includes(n) ? ratings.value.filter(r => r !== n) : [...ratings.value, n].sort((a, b) => b - a)
  load(true)
}
function clearRatings() { if (ratings.value.length) { ratings.value = []; load(true) } }
watch(sort, () => load(true))
function give() { if (customer.value && !customer.value.Guest) { open.value = true } else { showPanel('account') } }
function sent() { toast.value = w('Merci ! Votre avis sera publié après validation par la boutique.'); setTimeout(() => { toast.value = '' }, 6000) }
async function vote(r: any, value: 1 | -1) {
  try {
    const got = await $fetch<any>('/api/storefront/review-vote', { method: 'POST', body: { IdReview: r.Id, Vote: value } })
    if (got.Done) { r.Up = got.Up; r.Down = got.Down; votes[r.Id] = got.Vote }
  } catch { /* nothing changes */ }
}
async function report(r: any, reason: string) {
  reporting.value = 0
  try { await $fetch('/api/storefront/review-report', { method: 'POST', body: { IdReview: r.Id, Reason: reason } }) } catch { /* said as done: the visitor cannot do more */ }
  reported.value = [...reported.value, r.Id]
}
const REASONS = [['offensive', 'Propos injurieux ou offensants'], ['false', 'Faux avis ou hors sujet'], ['personal', 'Informations personnelles'], ['spam', 'Publicité ou spam'], ['other', 'Autre raison']]
const LABELS: Record<string, string> = {
  u18: 'Moins de 18 ans', '18-24': '18-24 ans', '25-34': '25-34 ans', '35-44': '35-44 ans', '45-54': '45-54 ans', '55-64': '55-64 ans', '65+': '65 ans et plus',
  female: 'Femme', male: 'Homme', other: 'Autre', lt1w: 'Moins d\'une semaine', '1w': '1 semaine', '1m': '1 mois', '3m': '3 mois', '6m': '6 mois', '1y': 'Plus d\'un an',
}
const label = (code: string) => w(LABELS[code] || code)
const dateOf = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(lang.value || 'fr', { day: 'numeric', month: 'short', year: 'numeric' }).format(d) }
const share = (n: number) => (summary.value.Total > 0 ? Math.round(100 * (Number(summary.value.Distribution?.[n]) || 0) / summary.value.Total) : 0)
const average = computed(() => (Number(summary.value.Average) || 0).toLocaleString(lang.value || 'fr', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const emit = defineEmits<{ empty: [] }>()
const hidden = computed(() => s.value.HideEmpty === true && !(summary.value.Total > 0))
if (hidden.value) { emit('empty') }
</script>

<template>
  <div v-if="!hidden" class="sf-prv" :class="['is-' + (s.Layout === 'stacked' ? 'stacked' : 'split'), 'is-' + (s.Cards === 'lines' ? 'lines' : 'boxed')]">
    <div class="sf-prv-side">
      <h2 class="sf-prv-title">{{ texts?.Title || w('Avis sur le produit') }}</h2>
      <template v-if="summary.Total > 0">
        <p class="sf-prv-score"><span class="sf-rv-stars is-static" :aria-label="average + ' / 5'"><span v-for="n in 5" :key="n" :class="{ 'is-on': n <= Math.round(summary.Average), 'is-half': n === Math.ceil(summary.Average) && summary.Average % 1 >= .25 && summary.Average % 1 < .75 }">★</span></span> <b>{{ average }}/5</b></p>
        <p class="sf-prv-count">({{ w('{a} avis sur le produit', { a: summary.Total }) }})</p>
        <p v-if="summary.RecommendRate !== null && form.Recommend !== false" class="sf-prv-rec">{{ w('{a} % des clients recommandent ce produit', { a: summary.RecommendRate }) }}</p>
        <div v-if="s.ShowFilters !== false" class="sf-prv-bars" role="group" :aria-label="w('Filtrer par note')">
          <label class="sf-prv-bar"><input type="checkbox" :checked="!ratings.length" @change="clearRatings"><span class="sf-prv-bar-l">{{ w('Tous ({a})', { a: summary.Total }) }}</span><span class="sf-prv-bar-t"><i style="width: 100%" /></span></label>
          <label v-for="n in [5, 4, 3, 2, 1]" :key="n" class="sf-prv-bar" :class="{ 'is-empty': !summary.Distribution?.[n] }">
            <input type="checkbox" :checked="ratings.includes(n)" :disabled="!summary.Distribution?.[n]" @change="toggleRating(n)">
            <span class="sf-prv-bar-l">{{ n }} ★ ({{ summary.Distribution?.[n] || 0 }})</span><span class="sf-prv-bar-t"><i :style="{ width: share(n) + '%' }" /></span>
          </label>
        </div>
      </template>
      <p v-else class="sf-muted">{{ w('Aucun avis pour le moment. Soyez le premier à donner le vôtre !') }}</p>
      <button type="button" class="sf-btn is-solid sf-prv-give" @click="give">{{ w('Donner mon avis') }}</button>
      <a v-if="form.Terms !== false && form.TermsUrl" :href="form.TermsUrl" class="sf-prv-terms">{{ w('Conditions de publication des avis') }}</a>
    </div>
    <div v-if="summary.Total > 0" class="sf-prv-main">
      <div v-if="s.ShowSort !== false" class="sf-prv-sort">
        <label>{{ w('Trier par') }}
          <select v-model="sort"><option value="recent">{{ w('Les plus récents') }}</option><option v-if="form.Votes !== false" value="helpful">{{ w('Les plus utiles') }}</option><option value="best">{{ w('Les mieux notés') }}</option><option value="worst">{{ w('Les moins bien notés') }}</option></select>
        </label>
      </div>
      <p v-if="!items.length && !loading" class="sf-muted">{{ w('Aucun avis avec cette note.') }}</p>
      <ul class="sf-prv-list" :aria-busy="loading">
        <li v-for="r in items" :key="r.Id" class="sf-prv-card">
          <div class="sf-prv-body">
            <div class="sf-rv-card-top"><span class="sf-rv-stars is-static" :aria-label="r.Rating + ' / 5'"><span v-for="n in 5" :key="n" :class="{ 'is-on': n <= Math.round(r.Rating) }">★</span></span><small>{{ dateOf(r.Date) }}</small></div>
            <b class="sf-prv-author">{{ r.Author }}</b>
            <small v-if="r.Gender" class="sf-rv-meta">{{ label(r.Gender) }}</small>
            <small v-if="r.AgeRange" class="sf-rv-meta">{{ label(r.AgeRange) }}</small>
            <span v-if="r.Verified" class="sf-prv-verified"><span aria-hidden="true">✓</span> {{ w('Acheteur vérifié') }}</span>
            <small v-if="r.UsageDuration" class="sf-rv-meta is-soft">{{ w('Utilise ce produit depuis {a}', { a: label(r.UsageDuration).toLowerCase() }) }}</small>
            <h3 v-if="r.Title" class="sf-prv-h">{{ r.Title }}</h3>
            <p v-if="r.Comment" class="sf-prv-text">{{ r.Comment }}</p>
            <p v-if="r.Recommend !== null" class="sf-rv-rec"><b>{{ w('Recommande : {a}', { a: w(r.Recommend ? 'Oui' : 'Non') }) }}</b></p>
          </div>
          <div v-if="form.Votes !== false || form.Report !== false" class="sf-prv-foot">
            <template v-if="form.Votes !== false">
              <span class="sf-prv-ask">{{ w('Cet avis vous a-t-il été utile ?') }}</span>
              <div class="sf-prv-votes">
                <button type="button" :class="{ 'is-on': votes[r.Id] === 1 }" :aria-pressed="votes[r.Id] === 1" :aria-label="w('Oui, utile')" @click="vote(r, 1)"><span aria-hidden="true">👍</span> {{ r.Up }}</button>
                <button type="button" :class="{ 'is-on': votes[r.Id] === -1 }" :aria-pressed="votes[r.Id] === -1" :aria-label="w('Non, pas utile')" @click="vote(r, -1)"><span aria-hidden="true">👎</span> {{ r.Down }}</button>
              </div>
            </template>
            <template v-if="form.Report !== false">
              <span v-if="reported.includes(r.Id)" class="sf-prv-reported">{{ w('Merci, la boutique va vérifier cet avis.') }}</span>
              <button v-else-if="reporting !== r.Id" type="button" class="sf-prv-report" @click="reporting = r.Id">{{ w('Signaler ce contenu') }}</button>
              <div v-else class="sf-prv-reasons" role="group" :aria-label="w('Pourquoi signalez-vous cet avis ?')">
                <span>{{ w('Pourquoi signalez-vous cet avis ?') }}</span>
                <button v-for="[code, text] in REASONS" :key="code" type="button" @click="report(r, code)">{{ w(text) }}</button>
                <button type="button" class="sf-link" @click="reporting = 0">{{ w('Annuler') }}</button>
              </div>
            </template>
          </div>
        </li>
      </ul>
      <button v-if="items.length < count" type="button" class="sf-btn is-outline sf-prv-more" :disabled="loading" @click="load(false)">{{ w(loading ? 'Chargement…' : 'Voir plus d\'avis') }}</button>
    </div>
    <LazySfReviewDrawer v-if="open" :product="product" @close="open = false" @sent="sent" />
    <Teleport to="body"><p v-if="toast" class="sf-rv-toast" role="status"><span aria-hidden="true">✓</span> {{ toast }} <button type="button" :aria-label="w('Fermer')" @click="toast = ''">✕</button></p></Teleport>
  </div>
</template>
