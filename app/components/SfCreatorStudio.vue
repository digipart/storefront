<script setup lang="ts">
// « Mon espace créateur » on the site (/creators/me): a creator signs in (or chooses a password from the link of the invitation e-mail, `?t=`), then sees the page as visitors will and changes it
// in place: profile, banner, looks, favourite pieces. Everything goes to api/creator/* of Digipart through this site (server/api/storefront/creator.post.ts); the creator space of Digipart does the same.
const props = defineProps<{ creators: any }>()
const site = inject<Ref<any>>('sfSite')!
const route = useRoute()
const w = useWords()
const lang = computed(() => site.value?.Route?.LanguageIsoCode || 'fr')
const languages = computed<string[]>(() => { const all = (site.value?.Languages || []).map((l: any) => String(l.LanguageIsoCode)); return all.length ? all : [lang.value] })
const query = () => ({ lang: lang.value, prefix: site.value?.Route?.Prefix || '' })
const loaded = ref(false), busy = ref(false), error = ref(''), note = ref('')
const me = ref<any>(null), products = ref<Record<number, any>>({})
const linkToken = computed(() => { const t = route.query.t; return typeof t === 'string' && /^[a-f0-9]{64}$/.test(t) ? t : '' })
const mode = ref<'login' | 'forgot' | 'password'>('login')
const sign = reactive({ Email: '', Password: '', PasswordConfirm: '', CurrentPassword: '' })
const panel = ref<'' | 'profile' | 'look' | 'picks' | 'account' | 'sales'>('')
const sales = ref<any>(null), copied = ref('')
const take = (answer: any) => { me.value = answer.Creator || null; products.value = { ...(answer.Products || {}) } }

onMounted(async () => {
  if (linkToken.value) { mode.value = 'password' }
  try { take(await $fetch<any>('/api/storefront/creator', { query: query() })) } catch { /* shown as signed out */ }
  loaded.value = true
  loadSales()
})

// ---- my link, my promo code, my sales (commission) ----
async function loadSales() {
  if (!me.value) { sales.value = null; return }
  try { sales.value = (await $fetch<any>('/api/storefront/creator-sales', { query: query() })).Sales || null } catch { sales.value = null }
}
watch(() => !!me.value, loadSales)
const myLink = computed(() => sales.value?.Slug ? window.location.origin + (site.value?.Route?.Prefix || '') + '/?c=' + sales.value.Slug : '')
const percent = (value: number) => String(Math.round(value * 100) / 100).replace('.', ',')
const euros = (value: number) => new Intl.NumberFormat(lang.value, { style: 'currency', currency: 'EUR' }).format(value)
const dayOf = (value: string) => { const d = new Date(value + 'T00:00:00'); return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat(lang.value).format(d) }
const SALE_STATUS: Record<string, string> = { pending: 'En attente', validated: 'Validée', paid: 'Payée', cancelled: 'Annulée', excluded: 'Non comptée' }
async function copy(what: string, text: string) {
  try { await navigator.clipboard.writeText(text); copied.value = what; setTimeout(() => { if (copied.value === what) { copied.value = '' } }, 1600) } catch { /* the field stays selectable */ }
}

/** One action; true when it went well. */
async function send(body: Record<string, unknown>): Promise<boolean> {
  if (busy.value) { return false }
  busy.value = true; error.value = ''; note.value = ''
  try {
    const answer = await $fetch<any>('/api/storefront/creator', { method: 'POST', query: query(), body })
    if (answer.Creator || ['login', 'logout', 'password'].includes(String(body.Action))) { take(answer) }
    if (!answer.Creator && me.value && answer.Error === 'Reconnectez-vous pour continuer.') { me.value = null; panel.value = '' }
    error.value = answer.Error || ''; note.value = answer.Note || ''
    return !answer.Error
  } catch { error.value = 'L\'espace créateur ne répond pas, merci de réessayer.'; return false } finally { busy.value = false }
}
async function submitSign() {
  if (mode.value === 'forgot') { await send({ Action: 'forgot', Email: sign.Email }); return }
  const ok = mode.value === 'password' ? await send({ Action: 'password', LinkToken: linkToken.value, Password: sign.Password, PasswordConfirm: sign.PasswordConfirm }) : await send({ Action: 'login', Email: sign.Email, Password: sign.Password })
  if (ok) { sign.Password = ''; sign.PasswordConfirm = ''; if (linkToken.value) { navigateTo({ path: route.path, query: {} }, { replace: true }) } }
}
async function upload(file: File): Promise<{ Url: string, MediaType: string } | null> {
  if (busy.value) { return null }
  busy.value = true; error.value = ''
  try {
    const form = new FormData(); form.append('File', file)
    const answer = await $fetch<any>('/api/storefront/creator-upload', { method: 'POST', body: form })
    if (answer.Error || !answer.Url) { error.value = answer.Error || 'Cette action n\'a pas pu être faite.'; return null }
    return answer
  } catch { error.value = 'L\'envoi du fichier a échoué, merci de réessayer.'; return null } finally { busy.value = false }
}
const picked = (event: Event): File | null => { const input = event.target as HTMLInputElement, file = input.files?.[0] || null; input.value = ''; return file }
// a photo goes through the photo tool first, a video is sent as it is
const chosen = new Map<string, File>()   // address of a photo sent in this visit -> the file it was cut from
const cut = async (file: File, kind: 'avatar' | 'banner' | 'look'): Promise<{ Url: string, MediaType: string } | null> => {
  const framed = file.type.startsWith('image/') ? await photoTool(file, kind, w) : file
  const sent = framed ? await upload(framed) : null
  if (sent && sent.MediaType === 'image') { chosen.set(sent.Url, file) }
  return sent
}
// « Recadrer »: the file chosen in this visit when there is one (nothing lost), the photo already sent otherwise
async function again(url: string, kind: 'avatar' | 'banner' | 'look'): Promise<{ Url: string, MediaType: string } | null> {
  if (busy.value || !url) { return null }
  let file = chosen.get(url) || null
  if (!file) {
    busy.value = true; error.value = ''
    try { const blob = await $fetch<Blob>('/api/storefront/creator-photo', { query: { u: url }, responseType: 'blob' }); file = new File([blob], 'photo.jpg', { type: blob.type }) } catch { error.value = 'Cette photo est illisible.' } finally { busy.value = false }
  }
  if (!file) { return null }
  const origin = file, sent = await cut(file, kind)
  if (sent) { chosen.set(sent.Url, origin) }
  return sent
}
async function recrop(kind: 'avatar' | 'banner' | 'look') {
  const sent = await again(kind === 'avatar' ? profile.Avatar : kind === 'banner' ? profile.Banner : look.Media, kind)
  if (!sent) { return }
  if (kind === 'avatar') { profile.Avatar = sent.Url } else if (kind === 'banner') { profile.Banner = sent.Url } else { look.Media = sent.Url; look.Pins = {} }
}
const drawer = ref<HTMLElement | null>(null)
function show(what: '' | 'profile' | 'look' | 'picks' | 'account' | 'sales') { error.value = ''; note.value = ''; panel.value = what; document.documentElement.style.overflow = what ? 'hidden' : ''; if (what) { nextTick(() => drawer.value?.focus()) } }
onBeforeUnmount(() => { document.documentElement.style.overflow = '' })

// ---- the page as visitors will see it, in the language of the page ----
const textOf = (iso: string) => (me.value?.Texts || []).find((t: any) => t.LanguageIsoCode === iso)
const drawn = computed(() => {
  const c = me.value, text = textOf(lang.value) || (c.Texts || []).find((t: any) => t.Bio || t.Tagline) || {}
  return { ...c, Tagline: text.Tagline || '', Bio: text.Bio || '', Commercial: false, Products: products.value, Suggestions: [] }
})
const STATUS: Record<string, string> = { draft: 'Votre page n\'est pas encore en ligne.', pending: 'Votre page attend la validation de la boutique.', published: 'Votre page est en ligne.' }

// ---- profile ----
const profile = reactive<{ Name: string, Avatar: string, Banner: string, BannerVideo: string, Socials: Record<string, string>, Texts: Record<string, { Tagline: string, Bio: string }>, tab: string }>({ Name: '', Avatar: '', Banner: '', BannerVideo: '', Socials: {}, Texts: {}, tab: 'fr' })
const NETWORKS = [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['pinterest', 'Pinterest'], ['website', 'Site web']] as const
function editProfile() {
  const c = me.value
  Object.assign(profile, { Name: c.Name, Avatar: c.Avatar, Banner: c.Banner, BannerVideo: c.BannerVideo, tab: languages.value.includes(lang.value) ? lang.value : languages.value[0] })
  profile.Socials = Object.fromEntries(NETWORKS.map(([key]) => [key, (c.Socials.find((s: any) => s.Network === key) || {}).Url || '']))
  profile.Texts = Object.fromEntries(languages.value.map(iso => [iso, { Tagline: textOf(iso)?.Tagline || '', Bio: textOf(iso)?.Bio || '' }]))
  show('profile')
}
async function pickAvatar(event: Event) { const file = picked(event); if (!file) { return } const sent = await cut(file, 'avatar'); if (sent) { if (sent.MediaType === 'image') { profile.Avatar = sent.Url } else { error.value = 'Choisissez une photo.' } } }
async function pickBanner(event: Event) { const file = picked(event); if (!file) { return } const sent = await cut(file, 'banner'); if (sent) { if (sent.MediaType === 'video') { profile.BannerVideo = sent.Url } else { profile.Banner = sent.Url } } }
async function saveProfile() {
  const ok = await send({ Action: 'profile', DisplayName: profile.Name, AvatarUrl: profile.Avatar, Banner: { ImageUrl: profile.Banner, VideoUrl: profile.BannerVideo },
    Socials: NETWORKS.map(([key]) => ({ Network: key, Url: (profile.Socials[key] || '').trim() })), Texts: Object.entries(profile.Texts).map(([iso, t]) => ({ LanguageIsoCode: iso, Tagline: t.Tagline, Bio: t.Bio })) })
  if (ok) { show('') }
}

// ---- a look ----
const look = reactive<{ Id: number, Type: string, Media: string, Poster: string, Caption: string, Ids: number[], Pins: Record<number, { X: number, Y: number }>, Rights: boolean, placing: number }>({ Id: 0, Type: 'image', Media: '', Poster: '', Caption: '', Ids: [], Pins: {}, Rights: false, placing: 0 })
function editLook(found?: any) {
  Object.assign(look, { Id: found?.Id || 0, Type: found?.Type || 'image', Media: found?.Media || '', Poster: found?.Poster || '', Caption: found?.Caption || '', Rights: false, placing: 0 })
  look.Ids = (found?.Products || []).map((p: any) => p.IdProduct)
  look.Pins = Object.fromEntries((found?.Products || []).filter((p: any) => p.X !== null && p.Y !== null).map((p: any) => [p.IdProduct, { X: p.X, Y: p.Y }]))
  show('look')
}
async function pickLook(event: Event) { const file = picked(event); if (!file) { return } const sent = await cut(file, 'look'); if (sent) { look.Media = sent.Url; look.Type = sent.MediaType; look.Poster = ''; look.Pins = {} } }
async function pickPoster(event: Event) { const file = picked(event); if (!file) { return } const sent = await upload(file); if (sent && sent.MediaType === 'image') { look.Poster = sent.Url } }
function place(event: MouseEvent) {
  if (!look.placing) { return }
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  look.Pins[look.placing] = { X: Math.round(((event.clientX - box.left) / box.width) * 1000) / 10, Y: Math.round(((event.clientY - box.top) / box.height) * 1000) / 10 }
  look.placing = 0
}
const known = (product: any) => { products.value[product.Id] = product }
async function saveLook() {
  if (!look.Media) { error.value = 'Ajoutez une photo ou une vidéo.'; return }
  const ok = await send({ Action: look.Id ? 'look-update' : 'look-add', IdLook: look.Id, MediaUrl: look.Media, MediaType: look.Type, PosterUrl: look.Poster, Caption: look.Caption, RightsAccepted: look.Rights,
    Products: look.Ids.map(id => ({ IdProduct: id, X: look.Pins[id]?.X ?? null, Y: look.Pins[id]?.Y ?? null })) })
  if (ok) { show('') }
}
async function deleteLook() { if (window.confirm(w('Supprimer ce look ?')) && await send({ Action: 'look-delete', IdLook: look.Id })) { show('') } }
async function moveLook(by: number) {
  const list = me.value.Looks.map((l: any) => l.Id), at = list.indexOf(look.Id), to = at + by
  if (at < 0 || to < 0 || to >= list.length) { return }
  list.splice(at, 1); list.splice(to, 0, look.Id)
  await send({ Action: 'look-order', IdLooks: list })
}

// ---- favourite pieces ----
const picks = ref<number[]>([])
function editPicks() { picks.value = [...me.value.PickIds]; show('picks') }
async function savePicks() { if (await send({ Action: 'picks', ProductIds: picks.value })) { show('') } }

// ---- account ----
async function changePassword() {
  if (await send({ Action: 'change-password', CurrentPassword: sign.CurrentPassword, Password: sign.Password, PasswordConfirm: sign.PasswordConfirm })) { sign.CurrentPassword = ''; sign.Password = ''; sign.PasswordConfirm = '' }
}
async function logout() { show(''); await send({ Action: 'logout' }) }
function change(what: 'profile' | 'look' | 'picks', found?: any) { if (what === 'profile') { editProfile() } else if (what === 'look') { editLook(found) } else { editPicks() } }
const TITLES: Record<string, string> = { profile: 'Mon profil', look: 'Look', picks: 'Mes pièces favorites', account: 'Mon compte', sales: 'Mon lien et mes ventes' }
</script>

<template>
  <div class="sf-creator-studio">
    <p v-if="!loaded" class="sf-muted sf-creator-sign">{{ w('Chargement…') }}</p>

    <form v-else-if="!me" class="sf-creator-sign sf-form" @submit.prevent="submitSign">
      <h1 class="sf-h">{{ w(mode === 'password' ? 'Choisissez votre mot de passe' : mode === 'forgot' ? 'Mot de passe oublié' : 'Espace créateur') }}</h1>
      <p v-if="mode === 'forgot'" class="sf-muted">{{ w('Indiquez votre adresse e-mail : nous vous envoyons un lien pour choisir un nouveau mot de passe.') }}</p>
      <p v-if="mode === 'login'" class="sf-muted">{{ w('Connectez-vous pour modifier votre page, vos looks et vos pièces favorites.') }}</p>
      <p v-if="error" class="sf-form-error" role="alert">{{ w(error) }}</p>
      <p v-if="note" class="sf-form-done" role="status">{{ w(note) }}</p>
      <label v-if="mode !== 'password'">{{ w('Adresse e-mail') }}<input v-model="sign.Email" type="email" autocomplete="username" maxlength="190" required></label>
      <label v-if="mode !== 'forgot'">{{ w('Mot de passe') }}<input v-model="sign.Password" type="password" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" :minlength="mode === 'password' ? 10 : undefined" maxlength="200" required><small v-if="mode === 'password'">{{ w('10 caractères au moins.') }}</small></label>
      <label v-if="mode === 'password'">{{ w('Confirmez le mot de passe') }}<input v-model="sign.PasswordConfirm" type="password" autocomplete="new-password" minlength="10" maxlength="200" required></label>
      <button type="submit" class="sf-btn" :disabled="busy">{{ w(mode === 'password' ? 'Enregistrer et continuer' : mode === 'forgot' ? 'Envoyer le lien' : 'Se connecter') }}</button>
      <p class="sf-creator-sign-more">
        <button v-if="mode === 'login'" type="button" @click="mode = 'forgot'; error = ''; note = ''">{{ w('Mot de passe oublié ?') }}</button>
        <button v-else type="button" @click="mode = 'login'; error = ''; note = ''">{{ w('Retour à la connexion') }}</button>
        <a v-if="creators.JoinUrl" :href="creators.JoinUrl">{{ w('Devenir créateur') }}</a>
      </p>
    </form>

    <template v-else>
      <div class="sf-creator-bar" :class="'is-' + me.PageStatus">
        <p><strong>{{ w(STATUS[me.PageStatus] || '') }}</strong><span v-if="me.PageStatus === 'draft'"> {{ w(me.Moderated ? 'Complétez-la, puis demandez sa mise en ligne.' : 'Complétez-la, puis mettez-la en ligne.') }}</span></p>
        <div>
          <button v-if="me.PageStatus === 'draft'" type="button" class="sf-btn" :disabled="busy" @click="send({ Action: 'profile', Submit: true })">{{ w(me.Moderated ? 'Demander la mise en ligne' : 'Mettre en ligne') }}</button>
          <a v-if="me.PageStatus === 'published' && me.Url" :href="me.Url" class="sf-btn is-outline">{{ w('Voir ma page') }}</a>
          <button v-if="sales" type="button" class="sf-btn is-outline" @click="show('sales'); loadSales()">{{ w('Mon lien et mes ventes') }}</button>
          <button type="button" class="sf-btn is-link" @click="show('account')">{{ w('Mon compte') }}</button>
        </div>
      </div>
      <p v-if="!panel && error" class="sf-form-error sf-creator-bar-note" role="alert">{{ w(error) }}</p>
      <p v-if="!panel && note" class="sf-creator-bar-note" role="status">{{ w(note) }}</p>
      <SfCreator :creator="drawn" edit @change="change" />

      <Teleport to="body">
        <div v-if="panel" class="sf-drawer" @keydown.esc="show('')">
          <div class="sf-drawer-veil" @click="show('')" />
          <aside ref="drawer" class="sf-drawer-panel sf-creator-panel" role="dialog" aria-modal="true" :aria-label="w(TITLES[panel]!)" tabindex="-1">
            <header class="sf-drawer-head"><h2>{{ w(panel === 'look' ? (look.Id ? 'Modifier le look' : 'Ajouter un look') : TITLES[panel]!) }}</h2><button type="button" :aria-label="w('Fermer')" @click="show('')">✕</button></header>
            <div class="sf-drawer-body sf-form">
              <p v-if="error" class="sf-form-error" role="alert">{{ w(error) }}</p>
              <p v-if="note" class="sf-form-done" role="status">{{ w(note) }}</p>

              <template v-if="panel === 'profile'">
                <div class="sf-creator-file"><span class="sf-creator-avatar"><img v-if="profile.Avatar" :src="profile.Avatar" alt=""><i v-else aria-hidden="true">{{ (profile.Name || '?').slice(0, 1) }}</i></span>
                  <label class="sf-btn is-outline">{{ w(busy ? 'Envoi…' : 'Changer ma photo') }}<input type="file" accept="image/jpeg,image/png,image/webp" class="sf-sr" :disabled="busy" @change="pickAvatar"></label>
                  <button v-if="profile.Avatar" type="button" class="sf-btn is-link" :disabled="busy" @click="recrop('avatar')">{{ w('Recadrer') }}</button></div>
                <div class="sf-creator-file is-banner"><span class="sf-creator-thumb"><video v-if="profile.BannerVideo" :src="profile.BannerVideo + '#t=0.1'" muted playsinline preload="metadata" /><img v-else-if="profile.Banner" :src="profile.Banner" alt=""></span>
                  <label class="sf-btn is-outline">{{ w(busy ? 'Envoi…' : 'Bannière : photo ou vidéo') }}<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" class="sf-sr" :disabled="busy" @change="pickBanner"></label>
                  <button v-if="profile.Banner" type="button" class="sf-btn is-link" :disabled="busy" @click="recrop('banner')">{{ w('Recadrer') }}</button>
                  <button v-if="profile.BannerVideo" type="button" class="sf-btn is-link" @click="profile.BannerVideo = ''">{{ w('Retirer la vidéo') }}</button></div>
                <label>{{ w('Votre nom ou votre pseudo') }}<input v-model="profile.Name" type="text" maxlength="120" required></label>
                <div v-if="languages.length > 1" class="sf-creator-tabs" role="tablist"><button v-for="iso in languages" :key="iso" type="button" role="tab" :aria-selected="profile.tab === iso" @click="profile.tab = iso">{{ iso.toUpperCase() }}</button></div>
                <template v-for="iso in languages" :key="iso">
                  <template v-if="profile.tab === iso && profile.Texts[iso]">
                    <label>{{ w('Votre phrase d\'accroche') }}<input v-model="profile.Texts[iso]!.Tagline" type="text" maxlength="200"></label>
                    <label>{{ w('Votre bio') }}<textarea v-model="profile.Texts[iso]!.Bio" rows="6" maxlength="4000" /></label>
                  </template>
                </template>
                <label v-for="[key, name] in NETWORKS" :key="key">{{ key === 'website' ? w('Site web') : name }}<input v-model="profile.Socials[key]" type="url" maxlength="300" placeholder="https://"></label>
              </template>

              <template v-else-if="panel === 'look'">
                <div v-if="look.Media" class="sf-creator-stage" :class="{ 'is-placing': look.placing }" @click="place">
                  <video v-if="look.Type === 'video'" :src="look.Media" :poster="look.Poster || undefined" controls muted playsinline preload="metadata" />
                  <img v-else :src="look.Media" alt="">
                  <template v-if="look.Type !== 'video'"><span v-for="id in look.Ids.filter(n => look.Pins[n])" :key="id" class="sf-creator-dot" :style="{ left: look.Pins[id]!.X + '%', top: look.Pins[id]!.Y + '%' }" :title="products[id]?.Name" /></template>
                </div>
                <p v-if="look.placing" class="sf-creator-hint" role="status">{{ w('Cliquez sur la photo, à l\'endroit de la pièce.') }}</p>
                <label class="sf-btn is-outline">{{ w(busy ? 'Envoi…' : look.Media ? 'Changer la photo ou la vidéo' : 'Choisir une photo ou une vidéo') }}<input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" class="sf-sr" :disabled="busy" @change="pickLook"></label>
                <button v-if="look.Media && look.Type !== 'video'" type="button" class="sf-btn is-link" :disabled="busy" @click="recrop('look')">{{ w('Recadrer') }}</button>
                <label v-if="look.Type === 'video'" class="sf-btn is-link">{{ w(look.Poster ? 'Changer l\'image de couverture' : 'Ajouter une image de couverture') }}<input type="file" accept="image/jpeg,image/png,image/webp" class="sf-sr" :disabled="busy" @change="pickPoster"></label>
                <p class="sf-muted">{{ w('Photo : JPEG, PNG ou WebP, 20 Mo au plus. Vidéo : MP4, MOV ou WebM, 100 Mo au plus.') }}</p>
                <label>{{ w('Légende') }}<textarea v-model="look.Caption" rows="3" maxlength="500" /></label>
                <h3>{{ w('Les pièces de ce look') }}</h3>
                <SfCreatorPicker v-model:ids="look.Ids" :products="products" :max="30" @known="known">
                  <template v-if="look.Type !== 'video'" #item="{ id }"><button type="button" class="sf-creator-place" :aria-pressed="look.placing === id" @click="look.placing = look.placing === id ? 0 : id">{{ w(look.Pins[id] ? 'Déplacer' : 'Placer sur la photo') }}</button></template>
                </SfCreatorPicker>
                <label v-if="!look.Id" class="sf-check"><input v-model="look.Rights" type="checkbox"><span>{{ w('Je confirme avoir les droits sur cette photo ou cette vidéo et j\'autorise la boutique à la montrer sur son site.') }}</span></label>
                <div v-if="look.Id" class="sf-creator-row">
                  <button type="button" class="sf-btn is-link" :disabled="busy" @click="moveLook(-1)">← {{ w('Avancer') }}</button>
                  <button type="button" class="sf-btn is-link" :disabled="busy" @click="moveLook(1)">{{ w('Reculer') }} →</button>
                  <button type="button" class="sf-btn is-link is-danger" :disabled="busy" @click="deleteLook">{{ w('Supprimer ce look') }}</button>
                </div>
              </template>

              <template v-else-if="panel === 'picks'">
                <SfCreatorPicker v-model:ids="picks" :products="products" :max="me.Limits.Picks" @known="known" />
              </template>

              <template v-else-if="panel === 'sales' && sales">
                <h3>{{ w('Mon lien à partager') }}</h3>
                <div class="sf-creator-copy"><input type="text" readonly :value="myLink" :aria-label="w('Mon lien à partager')" @focus="($event.target as HTMLInputElement).select()"><button type="button" class="sf-btn" @click="copy('link', myLink)">{{ w(copied === 'link' ? 'Copié' : 'Copier') }}</button></div>
                <p class="sf-muted">{{ w('Sur chaque page du site, le bouton « Copier mon lien » copie l’adresse de la page avec votre lien. La vente vous est attribuée pendant {n} jours après le clic.').replace('{n}', String(sales.CookieDays)) }}</p>
                <template v-if="sales.Code">
                  <h3>{{ w('Mon code promo') }}</h3>
                  <div class="sf-creator-copy"><input type="text" readonly :value="sales.Code.Code" :aria-label="w('Mon code promo')" @focus="($event.target as HTMLInputElement).select()"><button type="button" class="sf-btn" @click="copy('code', sales.Code.Code)">{{ w(copied === 'code' ? 'Copié' : 'Copier') }}</button></div>
                  <p class="sf-muted"><span v-if="sales.Code.Percent !== null">-{{ percent(sales.Code.Percent) }} %. </span>{{ w('Une commande passée avec ce code vous est attribuée, même sans clic sur votre lien.') }}</p>
                </template>
                <p class="sf-muted">{{ w('Votre commission : {p} % du prix H.T. des articles, remises déduites, sans les frais de port.').replace('{p}', percent(sales.Rate)) }}<span v-if="sales.ValidationDays">{{ ' ' + w('Elle est validée {n} jours après l’expédition ; un retour la réduit.').replace('{n}', String(sales.ValidationDays)) }}</span></p>
                <details v-if="sales.Qr"><summary>{{ w('QR code de mon lien') }}</summary><div class="sf-creator-qr" v-html="sales.Qr" /></details>
                <template v-if="sales.ShowSales">
                  <h3>{{ w('30 derniers jours') }}</h3>
                  <dl class="sf-creator-figures">
                    <div><dd>{{ sales.Month.Clicks }}</dd><dt>{{ w('Clics') }}</dt></div>
                    <div><dd>{{ sales.Month.Orders }}</dd><dt>{{ w('Commandes') }}</dt></div>
                    <div><dd>{{ euros(sales.Month.Sales) }}</dd><dt>{{ w('Ventes H.T.') }}</dt></div>
                  </dl>
                  <h3>{{ w('Mes commissions') }}</h3>
                  <dl class="sf-creator-figures">
                    <div><dd>{{ euros(sales.Commissions.Pending) }}</dd><dt>{{ w('En attente') }}</dt></div>
                    <div><dd>{{ euros(sales.Commissions.Validated) }}</dd><dt>{{ w('Validées, à recevoir') }}</dt></div>
                    <div><dd>{{ euros(sales.Commissions.Paid) }}</dd><dt>{{ w('Déjà reçues') }}</dt></div>
                  </dl>
                  <p v-if="!sales.Sales.length" class="sf-muted">{{ w('Aucune vente pour le moment.') }}</p>
                  <ul v-else class="sf-creator-sales">
                    <li v-for="(sale, index) in sales.Sales" :key="index">
                      <span>{{ dayOf(sale.Date) }}<small>{{ w(sale.Kind === 'adjustment' ? 'Remboursement après paiement' : sale.Source === 'code' ? 'Par mon code' : 'Par mon lien') }} · {{ w(SALE_STATUS[sale.Status] || '') }}</small></span>
                      <strong>{{ euros(sale.Commission) }}<small v-if="sale.Kind !== 'adjustment'">{{ euros(sale.Amount) }} {{ w('H.T.') }}</small></strong>
                    </li>
                  </ul>
                  <template v-if="sales.Payments.length">
                    <h3>{{ w('Paiements reçus') }}</h3>
                    <ul class="sf-creator-sales"><li v-for="(payment, index) in sales.Payments" :key="index"><span>{{ dayOf(payment.Date) }}<small v-if="payment.Reference">{{ payment.Reference }}</small></span><strong>{{ euros(payment.Amount) }}</strong></li></ul>
                  </template>
                </template>
              </template>

              <template v-else>
                <p class="sf-muted">{{ me.Email }}</p>
                <h3>{{ w('Changer mon mot de passe') }}</h3>
                <label>{{ w('Mot de passe actuel') }}<input v-model="sign.CurrentPassword" type="password" autocomplete="current-password" maxlength="200"></label>
                <label>{{ w('Nouveau mot de passe') }}<input v-model="sign.Password" type="password" autocomplete="new-password" minlength="10" maxlength="200"><small>{{ w('10 caractères au moins.') }}</small></label>
                <label>{{ w('Confirmez le mot de passe') }}<input v-model="sign.PasswordConfirm" type="password" autocomplete="new-password" minlength="10" maxlength="200"></label>
                <button type="button" class="sf-btn is-outline" :disabled="busy" @click="changePassword">{{ w('Changer mon mot de passe') }}</button>
              </template>
            </div>
            <footer class="sf-drawer-foot">
              <button v-if="panel === 'profile'" type="button" class="sf-btn sf-drawer-go" :disabled="busy" @click="saveProfile">{{ w('Enregistrer') }}</button>
              <button v-else-if="panel === 'look'" type="button" class="sf-btn sf-drawer-go" :disabled="busy || (!look.Id && !look.Rights)" @click="saveLook">{{ w(look.Id ? 'Enregistrer' : 'Ajouter ce look') }}</button>
              <button v-else-if="panel === 'picks'" type="button" class="sf-btn sf-drawer-go" :disabled="busy" @click="savePicks">{{ w('Enregistrer') }}</button>
              <button v-else-if="panel === 'sales'" type="button" class="sf-btn sf-drawer-go" @click="copy('link', myLink)">{{ w(copied === 'link' ? 'Copié' : 'Copier mon lien') }}</button>
              <button v-else type="button" class="sf-btn is-outline sf-drawer-go" @click="logout">{{ w('Se déconnecter') }}</button>
            </footer>
          </aside>
        </div>
      </Teleport>
    </template>
  </div>
</template>
