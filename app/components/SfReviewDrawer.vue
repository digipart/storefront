<script setup lang="ts">
// « Donner mon avis » in a side panel: the note, the criteria of the shop, then the questions set in Digipart (Avis clients > Formulaire du site), an optional preview with the publication terms, and a message once sent.
const props = defineProps<{ product: any }>()
const emit = defineEmits<{ close: [], sent: [] }>()
const site = inject<Ref<any>>('sfSite')!
const w = useWords()
const lang = computed(() => site.value?.Route?.LanguageIsoCode || '')
const [{ data: subjectsData }, { data: summary }] = await Promise.all([
  useFetch<any>('/api/storefront/review', { query: { lang }, key: 'sf-review-subjects' }),
  useFetch<any>('/api/storefront/product-reviews', { query: { id: props.product.Id, limit: 0, lang }, key: 'sf-review-form-' + props.product.Id }),
])
const subjects = computed(() => subjectsData.value?.Subjects || [])
const form = computed(() => summary.value?.Form || { Title: 'required', Comment: 'optional', Usage: 'optional', Nickname: 'required', Age: 'optional', Gender: 'optional', Recommend: true, Preview: true, Terms: true, TermsUrl: '' })
const AGES = ['u18', '18-24', '25-34', '35-44', '45-54', '55-64', '65+']
const GENDERS = ['female', 'male', 'other']
const USAGES = ['lt1w', '1w', '1m', '3m', '6m', '1y']

const rating = ref(0), hover = ref(0), title = ref(''), comment = ref(''), usage = ref(''), recommend = ref<boolean | null>(null), nickname = ref(''), age = ref(''), gender = ref(''), website = ref(''), accepted = ref(false)
const details = reactive<Record<number, number>>({})
const step = ref<'form' | 'preview'>('form')
const busy = ref(false), error = ref(''), field = ref('')
const panel = ref<HTMLElement | null>(null)
const today = new Date().toISOString().slice(0, 10)
const asked = (key: string) => form.value[key] !== 'off'
const optional = (key: string) => form.value[key] === 'optional'

onMounted(() => { document.documentElement.style.overflow = 'hidden'; nextTick(() => panel.value?.focus()) })
onBeforeUnmount(() => { document.documentElement.style.overflow = '' })

function check(): boolean {
  error.value = ''
  field.value = ''
  const fail = (key: string, text: string) => { field.value = key; error.value = w(text); nextTick(() => panel.value?.querySelector<HTMLElement>('[data-field="' + key + '"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' })); return false }
  if (!rating.value) { return fail('rating', 'Choisissez une note de 1 à 5.') }
  const missing = subjects.value.find((s: any) => s.Mandatory && !details[s.Id])
  if (missing) { return fail('subject-' + missing.Id, 'Merci de noter tous les critères demandés.') }
  if (form.value.Title === 'required' && !title.value.trim()) { return fail('title', 'Donnez un titre à votre avis.') }
  if (form.value.Usage === 'required' && !usage.value) { return fail('usage', 'Indiquez depuis combien de temps vous utilisez ce produit.') }
  if (form.value.Comment === 'required' && !comment.value.trim()) { return fail('comment', 'Dites-nous en plus sur ce produit.') }
  if (form.value.Nickname === 'required' && !nickname.value.trim()) { return fail('nickname', 'Choisissez un pseudo.') }
  if (form.value.Age === 'required' && !age.value) { return fail('age', 'Indiquez votre tranche d\'âge.') }
  if (form.value.Gender === 'required' && !gender.value) { return fail('gender', 'Indiquez votre genre.') }
  return true
}
function next() {
  if (!check()) { return }
  if (form.value.Preview) { step.value = 'preview'; nextTick(() => panel.value?.querySelector('.sf-drawer-body')?.scrollTo({ top: 0 })) } else { send() }
}
async function send() {
  if (busy.value || !check()) { return }
  if (form.value.Terms && !accepted.value) { field.value = 'terms'; error.value = w('Acceptez les conditions de publication pour envoyer votre avis.'); return }
  busy.value = true
  error.value = ''
  try {
    const answer = await $fetch<any>('/api/storefront/review', { method: 'POST', query: { lang: lang.value }, body: {
      IdProduct: props.product.Id, Rating: rating.value, Title: title.value, Comment: comment.value, UsageDuration: usage.value, Recommend: recommend.value, Nickname: nickname.value, AgeRange: age.value, Gender: gender.value,
      Website: website.value, Details: Object.entries(details).map(([Id, Rating]) => ({ Id, Rating })),
    } })
    if (answer.Done) { emit('sent'); emit('close') } else { error.value = w(answer.Error || 'Votre avis n\'a pas pu être envoyé, merci de réessayer.') }
  } catch { error.value = w('Votre avis n\'a pas pu être envoyé, merci de réessayer.') } finally { busy.value = false }
}
const label = (_kind: string, code: string) => w(({
  u18: 'Moins de 18 ans', '18-24': '18-24 ans', '25-34': '25-34 ans', '35-44': '35-44 ans', '45-54': '45-54 ans', '55-64': '55-64 ans', '65+': '65 ans et plus',
  female: 'Femme', male: 'Homme', other: 'Autre',
  lt1w: 'Moins d\'une semaine', '1w': '1 semaine', '1m': '1 mois', '3m': '3 mois', '6m': '6 mois', '1y': 'Plus d\'un an',
} as Record<string, string>)[code] || code)
const usageLine = computed(() => (usage.value ? w('Utilise ce produit depuis {a}', { a: label('usage', usage.value).toLowerCase() }) : ''))
const dateText = computed(() => new Intl.DateTimeFormat(lang.value || 'fr', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(today)))
</script>

<template>
  <Teleport to="body">
    <div class="sf-drawer sf-rv-drawer" @keydown.esc="emit('close')">
      <div class="sf-drawer-veil" @click="emit('close')" />
      <aside ref="panel" class="sf-drawer-panel" role="dialog" aria-modal="true" :aria-label="w('Donner mon avis')" tabindex="-1">
        <header class="sf-drawer-head">
          <button v-if="step === 'preview'" type="button" class="sf-rv-back" :aria-label="w('Retour')" @click="step = 'form'">‹</button>
          <h2>{{ w('Donner mon avis') }}</h2>
          <button type="button" :aria-label="w('Fermer')" @click="emit('close')">✕</button>
        </header>
        <div class="sf-drawer-body">
          <div class="sf-rv-product">
            <img v-if="product.Images?.[0]" :src="product.Images[0]" alt="" width="64" height="64" loading="lazy">
            <span><span>{{ product.Name }}</span><b v-if="product.Brand">{{ product.Brand }}</b></span>
          </div>

          <form v-if="step === 'form'" class="sf-rv-form" novalidate @submit.prevent="next">
            <div class="sf-rv-row sf-rv-rate" data-field="rating" :class="{ 'is-wrong': field === 'rating' }">
              <span class="sf-rv-h">{{ w('Évaluez ce produit') }}</span>
              <span class="sf-rv-stars" role="radiogroup" :aria-label="w('Votre note')" @mouseleave="hover = 0">
                <button v-for="n in 5" :key="n" type="button" role="radio" :aria-checked="n === rating" :aria-label="n + ' / 5'" :class="{ 'is-on': n <= (hover || rating) }" @mouseenter="hover = n" @click="rating = n">★</button>
              </span>
            </div>
            <fieldset v-for="s in subjects" :key="s.Id" class="sf-rate sf-rv-sub" :data-field="'subject-' + s.Id" :class="{ 'is-wrong': field === 'subject-' + s.Id }">
              <legend>{{ s.Name }}<small v-if="!s.Mandatory"> ({{ w('facultatif') }})</small></legend>
              <span v-if="!s.Scale" class="sf-rate-stars"><button v-for="n in 5" :key="n" type="button" :class="{ 'is-on': n <= (details[s.Id] || 0) }" :aria-label="n + ' / 5'" @click="details[s.Id] = n">★</button></span>
              <span v-else class="sf-rate-scale">
                <span class="sf-rate-dots"><button v-for="n in 5" :key="n" type="button" :class="{ 'is-on': n === details[s.Id] }" :aria-label="n + ' / 5'" :aria-pressed="n === details[s.Id]" @click="details[s.Id] = n" /></span>
                <small class="sf-rate-labels"><span>{{ s.Min }}</span><span>{{ s.Mid }}</span><span>{{ s.Max }}</span></small>
              </span>
            </fieldset>

            <div v-if="asked('Title') || asked('Usage') || asked('Comment')" class="sf-rv-group">
              <h3>{{ w('Faites-nous part de votre expérience') }}</h3>
              <label v-if="asked('Title')" class="sf-rv-field" data-field="title" :class="{ 'is-wrong': field === 'title' }">
                <span class="sf-rv-lab"><span>{{ w('Titre de votre avis') }}<small v-if="optional('Title')"> ({{ w('facultatif') }})</small></span><small>{{ title.length }}/50</small></span>
                <input v-model="title" type="text" maxlength="50" :placeholder="w('Exemple : J\'adore !')" autocomplete="off">
              </label>
              <label v-if="asked('Usage')" class="sf-rv-field" data-field="usage" :class="{ 'is-wrong': field === 'usage' }">
                <span class="sf-rv-lab"><span>{{ w('Depuis combien de temps utilisez-vous ce produit ?') }}<small v-if="optional('Usage')"> ({{ w('facultatif') }})</small></span></span>
                <select v-model="usage"><option value="">{{ w('Sélectionner une option') }}</option><option v-for="u in USAGES" :key="u" :value="u">{{ label('usage', u) }}</option></select>
              </label>
              <label v-if="asked('Comment')" class="sf-rv-field" data-field="comment" :class="{ 'is-wrong': field === 'comment' }">
                <span class="sf-rv-lab"><span>{{ w('Dites-nous en plus') }}<small v-if="optional('Comment')"> ({{ w('facultatif') }})</small></span><small>{{ comment.length }}/1000</small></span>
                <textarea v-model="comment" rows="5" maxlength="1000" :placeholder="w('Exemple : J\'ai acheté ce produit le mois dernier et je l\'adore. Il est facile à utiliser et tient toute la journée…')" />
              </label>
            </div>

            <div v-if="form.Recommend" class="sf-rv-group">
              <h3>{{ w('Recommandez-vous ce produit à un(e) ami(e) ?') }} <small>({{ w('facultatif') }})</small></h3>
              <div class="sf-rv-yesno">
                <button type="button" :class="{ 'is-on': recommend === true }" :aria-pressed="recommend === true" @click="recommend = recommend === true ? null : true"><span aria-hidden="true">👍</span> {{ w('Oui') }}</button>
                <button type="button" :class="{ 'is-on': recommend === false }" :aria-pressed="recommend === false" @click="recommend = recommend === false ? null : false"><span aria-hidden="true">👎</span> {{ w('Non') }}</button>
              </div>
            </div>

            <div v-if="asked('Nickname') || asked('Age') || asked('Gender')" class="sf-rv-group">
              <h3>{{ w('Vos informations') }}</h3>
              <label v-if="asked('Nickname')" class="sf-rv-field" data-field="nickname" :class="{ 'is-wrong': field === 'nickname' }">
                <span class="sf-rv-lab"><span>{{ w('Pseudo') }}</span><small>{{ nickname.length }}/25</small></span>
                <input v-model="nickname" type="text" maxlength="25" autocomplete="nickname" :placeholder="w('Exemple : bob27')">
                <small class="sf-rv-hint">{{ w('Il signe votre avis : n\'indiquez ni votre nom complet ni votre e-mail.') }}</small>
              </label>
              <label v-if="asked('Age')" class="sf-rv-field" data-field="age" :class="{ 'is-wrong': field === 'age' }">
                <span class="sf-rv-lab"><span>{{ w('Tranche d\'âge') }}<small v-if="optional('Age')"> ({{ w('facultatif') }})</small></span></span>
                <select v-model="age"><option value="">{{ w('Sélectionner une option') }}</option><option v-for="a in AGES" :key="a" :value="a">{{ label('age', a) }}</option></select>
              </label>
              <div v-if="asked('Gender')" class="sf-rv-field" data-field="gender" :class="{ 'is-wrong': field === 'gender' }">
                <span class="sf-rv-lab"><span>{{ w('Genre') }}<small v-if="optional('Gender')"> ({{ w('facultatif') }})</small></span></span>
                <div class="sf-rv-chips"><button v-for="g in GENDERS" :key="g" type="button" :class="{ 'is-on': gender === g }" :aria-pressed="gender === g" @click="gender = gender === g ? '' : g">{{ label('gender', g) }}</button></div>
              </div>
            </div>
            <input v-model="website" type="text" name="website" class="sf-sr" tabindex="-1" autocomplete="off" aria-hidden="true">
            <label v-if="!form.Preview && form.Terms" class="sf-rv-terms" data-field="terms" :class="{ 'is-wrong': field === 'terms' }">
              <input v-model="accepted" type="checkbox">
              <span>{{ w('J\'ai lu et j\'accepte les') }} <a v-if="form.TermsUrl" :href="form.TermsUrl" target="_blank" rel="noopener">{{ w('conditions de publication des avis') }}</a><template v-else>{{ w('conditions de publication des avis') }}</template>.</span>
            </label>
          </form>

          <div v-else class="sf-rv-preview">
            <p class="sf-rv-h">{{ w('Visualisez votre avis ci-dessous :') }}</p>
            <article class="sf-rv-card">
              <div class="sf-rv-card-top"><span class="sf-rv-stars is-static" :aria-label="rating + ' / 5'"><span v-for="n in 5" :key="n" :class="{ 'is-on': n <= rating }">★</span></span><small>{{ dateText }}</small></div>
              <b v-if="nickname">{{ nickname }}</b>
              <small v-if="gender" class="sf-rv-meta">{{ label('gender', gender) }}</small>
              <small v-if="age" class="sf-rv-meta">{{ label('age', age) }}</small>
              <small v-if="usageLine" class="sf-rv-meta is-soft">{{ usageLine }}</small>
              <h4 v-if="title">{{ title }}</h4>
              <p v-if="comment">{{ comment }}</p>
              <p v-if="recommend !== null" class="sf-rv-rec"><b>{{ w('Recommande : {a}', { a: w(recommend ? 'Oui' : 'Non') }) }}</b></p>
            </article>
            <p class="sf-rv-note">{{ w('Votre avis sera publié après validation par la boutique.') }}</p>
          </div>
        </div>
        <footer class="sf-drawer-foot sf-rv-foot">
          <label v-if="step === 'preview' && form.Terms" class="sf-rv-terms" :class="{ 'is-wrong': field === 'terms' }">
            <input v-model="accepted" type="checkbox">
            <span>{{ w('J\'ai lu et j\'accepte les') }} <a v-if="form.TermsUrl" :href="form.TermsUrl" target="_blank" rel="noopener">{{ w('conditions de publication des avis') }}</a><template v-else>{{ w('conditions de publication des avis') }}</template>.</span>
          </label>
          <p v-if="error" class="sf-form-error" role="alert">{{ error }}</p>
          <button v-if="step === 'form'" type="button" class="sf-btn is-solid sf-rv-go" :disabled="busy" @click="next">{{ w(form.Preview ? 'Suivant' : (busy ? 'Envoi…' : 'Publier mon avis')) }}</button>
          <button v-else type="button" class="sf-btn is-solid sf-rv-go" :disabled="busy" @click="send">{{ w(busy ? 'Envoi…' : 'Publier mon avis') }}</button>
        </footer>
      </aside>
    </div>
  </Teleport>
</template>
