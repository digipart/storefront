<script setup lang="ts">
// The page of a creator: the banner (a photo or a video), who it is, the looks with the pieces worn, the favourite pieces, other creators. `edit`: the same page drawn for the creator who
// changes it (app/components/SfCreatorStudio.vue): each part has its button, a look opens its form instead of the viewer, and what waits for the shop says so.
const props = defineProps<{ creator: any, edit?: boolean }>()
const emit = defineEmits<{ change: [what: 'profile' | 'look' | 'picks', look?: any] }>()
const w = useWords()
const NAMES: Record<string, string> = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', pinterest: 'Pinterest', facebook: 'Facebook', website: 'Site web' }
const socials = computed(() => (props.creator.Socials || []).map((s: any) => ({ Name: s.Network === 'website' ? w('Site web') : NAMES[s.Network] || s.Network, URL: s.Url })))
const product = (id: number) => props.creator.Products?.[id] || null
const worn = (look: any) => look.Products.map((p: any) => product(p.IdProduct)).filter(Boolean)
const picks = computed(() => (props.creator.PickIds || []).map((id: number) => product(id)).filter(Boolean))
const shown = ref<any>(null)
const pinOpen = ref(0)
const dialog = ref<HTMLElement | null>(null)
function open(look: any) {
  if (props.edit) { emit('change', 'look', look); return }
  shown.value = look; pinOpen.value = 0
  document.documentElement.style.overflow = 'hidden'
  nextTick(() => dialog.value?.focus())
}
function close() { shown.value = null; document.documentElement.style.overflow = '' }
function step(by: number) {
  const list = props.creator.Looks, at = list.findIndex((look: any) => look.Id === shown.value?.Id)
  if (at >= 0 && list.length > 1) { shown.value = list[(at + by + list.length) % list.length]; pinOpen.value = 0 }
}
onBeforeUnmount(() => { if (shown.value) { document.documentElement.style.overflow = '' } })
const STATUS: Record<string, string> = { pending: 'En attente de validation', refused: 'Refusé' }
</script>

<template>
  <article class="sf-creator" :class="{ 'is-edit': edit }">
    <div class="sf-creator-banner" :class="{ 'is-empty': !creator.Banner && !creator.BannerVideo }">
      <video v-if="creator.BannerVideo" :src="creator.BannerVideo" :poster="creator.Banner || undefined" autoplay muted loop playsinline preload="metadata" />
      <img v-else-if="creator.Banner" :src="creator.Banner" alt="" fetchpriority="high" decoding="async">
      <button v-if="edit" type="button" class="sf-creator-edit" @click="emit('change', 'profile')">{{ w(creator.Banner || creator.BannerVideo ? 'Modifier la bannière' : 'Ajouter une bannière') }}</button>
    </div>
    <header class="sf-creator-head">
      <span class="sf-creator-avatar"><img v-if="creator.Avatar" :src="creator.Avatar" :alt="creator.Name" decoding="async"><i v-else aria-hidden="true">{{ (creator.Name || '?').slice(0, 1) }}</i></span>
      <div class="sf-creator-who">
        <h1 class="sf-h">{{ creator.Name }}</h1>
        <p v-if="creator.Tagline" class="sf-creator-tagline">{{ creator.Tagline }}</p>
        <p v-if="creator.Commercial" class="sf-creator-mention">{{ w('Collaboration commerciale') }}</p>
        <SfSocial v-if="socials.length" :list="socials" display="icons" />
      </div>
      <button v-if="edit" type="button" class="sf-btn is-outline" @click="emit('change', 'profile')">{{ w('Modifier mon profil') }}</button>
    </header>
    <p v-if="creator.Bio" class="sf-creator-bio">{{ creator.Bio }}</p>
    <p v-else-if="edit" class="sf-creator-bio sf-muted">{{ w('Présentez-vous en quelques lignes : votre style, ce que vous aimez porter.') }}</p>

    <section v-if="creator.Looks.length || edit" class="sf-creator-part">
      <div class="sf-creator-part-head"><h2 class="sf-h">{{ w('Looks') }}</h2><button v-if="edit" type="button" class="sf-btn" @click="emit('change', 'look')">{{ w('Ajouter un look') }}</button></div>
      <p v-if="!creator.Looks.length" class="sf-muted">{{ w('Ajoutez votre premier look : une photo ou une vidéo, et les pièces que vous portez.') }}</p>
      <div class="sf-creator-looks">
        <button v-for="look in creator.Looks" :key="look.Id" type="button" class="sf-creator-look" :aria-label="look.Caption || w('Voir le look')" @click="open(look)">
          <video v-if="look.Type === 'video' && !look.Poster" :src="look.Media + '#t=0.1'" muted playsinline preload="metadata" />
          <img v-else :src="look.Type === 'video' ? look.Poster : look.Media" alt="" loading="lazy" decoding="async">
          <span v-if="look.Type === 'video'" class="sf-creator-play" aria-hidden="true">▶</span>
          <span v-if="edit && STATUS[look.Status]" class="sf-creator-state" :class="'is-' + look.Status">{{ w(STATUS[look.Status]!) }}</span>
          <span v-if="worn(look).length" class="sf-creator-count">{{ w(worn(look).length > 1 ? '{a} pièces' : '{a} pièce', { a: worn(look).length }) }}</span>
        </button>
      </div>
    </section>

    <section v-if="picks.length || edit" class="sf-creator-part">
      <div class="sf-creator-part-head"><h2 class="sf-h">{{ w(edit ? 'Mes pièces favorites' : 'Pièces favorites') }}</h2><button v-if="edit" type="button" class="sf-btn is-outline" @click="emit('change', 'picks')">{{ w('Choisir mes pièces') }}</button></div>
      <p v-if="!picks.length" class="sf-muted">{{ w('Choisissez les pièces de la boutique que vous préférez.') }}</p>
      <div class="sf-grid sf-creator-picks" :style="{ '--cols': 4, '--gx': '16px', '--gy': '32px' }">
        <SfProductCard v-for="item in picks" :key="item.Id" :product="item" :quick="!edit" :heart="!edit" />
      </div>
    </section>

    <section v-if="!edit && creator.Suggestions?.length" class="sf-creator-part">
      <div class="sf-creator-part-head"><h2 class="sf-h">{{ w('D\'autres créateurs') }}</h2><a v-if="creator.ListUrl" :href="creator.ListUrl" class="sf-btn is-link">{{ w('Tous les créateurs') }}</a></div>
      <div class="sf-creators-grid"><SfCreatorCard v-for="other in creator.Suggestions.slice(0, 4)" :key="other.Id" :creator="other" /></div>
    </section>

    <Teleport to="body">
      <div v-if="shown" class="sf-creator-viewer" @keydown.esc="close" @keydown.left="step(-1)" @keydown.right="step(1)">
        <div class="sf-drawer-veil" @click="close" />
        <div ref="dialog" class="sf-creator-viewer-box" role="dialog" aria-modal="true" :aria-label="shown.Caption || w('Look')" tabindex="-1">
          <button type="button" class="sf-creator-viewer-close" :aria-label="w('Fermer')" @click="close">✕</button>
          <div class="sf-creator-viewer-media">
            <video v-if="shown.Type === 'video'" :key="shown.Id" :src="shown.Media" :poster="shown.Poster || undefined" controls autoplay muted loop playsinline />
            <template v-else>
              <img :src="shown.Media" :alt="shown.Caption">
              <template v-for="spot in shown.Products" :key="spot.IdProduct">
                <div v-if="spot.X !== null && spot.Y !== null && product(spot.IdProduct)" class="sf-pin" :class="{ 'is-open': pinOpen === spot.IdProduct, 'is-left': spot.X > 60, 'is-up': spot.Y > 60 }" :style="{ '--x': spot.X + '%', '--y': spot.Y + '%', '--mx': spot.X + '%', '--my': spot.Y + '%' }">
                  <button type="button" :aria-expanded="pinOpen === spot.IdProduct" :aria-label="w('Voir le produit {a}', { a: product(spot.IdProduct).Name })" @click="pinOpen = pinOpen === spot.IdProduct ? 0 : spot.IdProduct"><span /></button>
                  <a v-if="pinOpen === spot.IdProduct" :href="product(spot.IdProduct).Url" class="sf-pin-card">
                    <img v-if="product(spot.IdProduct).Images[0]" :src="product(spot.IdProduct).Images[0]" alt="">
                    <span><strong>{{ product(spot.IdProduct).Name }}</strong><span><SfPrice :product="product(spot.IdProduct)" :compare="false" /></span><u>{{ w('Voir le produit') }}</u></span>
                  </a>
                </div>
              </template>
            </template>
            <button v-if="creator.Looks.length > 1" type="button" class="sf-creator-viewer-step is-prev" :aria-label="w('Précédent')" @click="step(-1)">‹</button>
            <button v-if="creator.Looks.length > 1" type="button" class="sf-creator-viewer-step is-next" :aria-label="w('Suivant')" @click="step(1)">›</button>
          </div>
          <aside class="sf-creator-viewer-side">
            <p class="sf-creator-viewer-who"><span class="sf-creator-avatar is-small"><img v-if="creator.Avatar" :src="creator.Avatar" alt=""><i v-else aria-hidden="true">{{ creator.Name.slice(0, 1) }}</i></span><strong>{{ creator.Name }}</strong></p>
            <p v-if="shown.Caption" class="sf-creator-viewer-caption">{{ shown.Caption }}</p>
            <h3 v-if="worn(shown).length">{{ w('Dans ce look') }}</h3>
            <ul class="sf-creator-worn">
              <li v-for="item in worn(shown)" :key="item.Id">
                <a :href="item.Url"><img v-if="item.Images[0]" :src="item.Images[0]" alt="" loading="lazy"><span><strong>{{ item.Name }}</strong><span><SfPrice :product="item" /></span><u>{{ w('Voir le produit') }}</u></span></a>
              </li>
            </ul>
          </aside>
        </div>
      </div>
    </Teleport>
  </article>
</template>
