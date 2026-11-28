<script setup lang="ts">
// The photos of a product full screen: each photo fills the whole window (it is cut to its width, never shown small on an empty ground) and, on a computer, moves up and down with the pointer so
// that all of it can be seen; swipe from one to the next, pinch (or double tap, or the wheel) to zoom into one, drag to move inside it; the small pictures, laid over the photo, jump to a photo.
const props = defineProps<{ images: string[], start: number, name: string, video?: { Type: string, Src: string, MimeType: string, Cover: boolean } | null, change?: string }>()
// the photos and the video in the order of the product page (SfGallery.vue): the video plays here too, it is never zoomed
type Slide = { kind: 'img' | 'file' | 'vimeo', src: string, i: number }
const slides = computed<Slide[]>(() => {
  const list: Slide[] = props.images.map((src, i) => ({ kind: 'img', src, i }))
  const v = props.video
  if (!v?.Src || (v.Type !== 'file' && v.Type !== 'vimeo')) { return list }
  const film: Slide = { kind: v.Type, src: v.Type === 'vimeo' ? v.Src + '?background=1&autoplay=1&loop=1&muted=1&dnt=1' : v.Src, i: -1 }
  return v.Cover ? [film, ...list] : [...list, film]
})
const onFilm = computed(() => slides.value[index.value]?.kind !== 'img')
const emit = defineEmits<{ close: [] }>()
const w = useWords()
// the bag of the visitor, a tap away from the photos: it closes them and opens the cart panel
const { cart, show } = useCart()
const toCart = () => { emit('close'); show('cart') }
const index = ref(props.start)
const track = ref<HTMLElement | null>(null)
const root = ref<HTMLElement | null>(null)
const view = reactive({ scale: 1, x: 0, y: 0 })
const zoomed = computed(() => view.scale > 1.01)
const pointers = new Map<number, { x: number, y: number }>()
let pinch = 0, lastTap = 0, moved = false

const reset = () => { view.scale = 1; view.x = 0; view.y = 0 }
function clamp() {
  const box = track.value
  if (!box) { return }
  const maxX = (box.clientWidth * (view.scale - 1)) / 2, maxY = (box.clientHeight * (view.scale - 1)) / 2
  view.x = Math.max(-maxX, Math.min(maxX, view.x)); view.y = Math.max(-maxY, Math.min(maxY, view.y))
}
function zoomTo(scale: number) { if (onFilm.value) { return } view.scale = Math.max(1, Math.min(4, scale)); if (!zoomed.value) { reset() } else { clamp() } }
// a thumbnail, an arrow or a key: the photo fades into the next one (section setting « Photo agrandie : passage à la suivante »), or slides to it; a finger always slides
const fading = ref(false)
let fadeTimer: ReturnType<typeof setTimeout> | null = null
function go(to: number, smooth = true) {
  const next = Math.max(0, Math.min(slides.value.length - 1, to))
  const box = track.value
  const jump = () => { index.value = next; reset(); if (box) { box.scrollTo({ left: next * box.clientWidth, behavior: 'auto' }) } }
  if (!smooth || next === index.value || !box) { jump(); return }
  if (props.change !== 'slide' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (fadeTimer) { clearTimeout(fadeTimer) }
    fading.value = true
    fadeTimer = setTimeout(() => { jump(); requestAnimationFrame(() => { fading.value = false }) }, 180)
    return
  }
  index.value = next; reset()
  box.scrollTo({ left: next * box.clientWidth, behavior: 'smooth' })
}
function onScroll() { const box = track.value; if (box && !zoomed.value) { const now = Math.round(box.scrollLeft / box.clientWidth); if (now !== index.value) { index.value = now } } }
function down(event: PointerEvent) {
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }); moved = false
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y) / view.scale }
}
function move(event: PointerEvent) {
  const before = pointers.get(event.pointerId)
  if (!before) { return }
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (pointers.size === 2 && pinch > 0) { const [a, b] = [...pointers.values()]; zoomTo(Math.hypot(a.x - b.x, a.y - b.y) / pinch); moved = true; return }
  if (zoomed.value && pointers.size === 1) { view.x += event.clientX - before.x; view.y += event.clientY - before.y; clamp(); moved = true }
}
function up(event: PointerEvent) {
  pointers.delete(event.pointerId)
  if (pointers.size < 2) { pinch = 0 }
  if (pointers.size === 0 && !moved && event.pointerType !== 'mouse') {   // a double tap zooms in, then out
    const now = Date.now()
    if (now - lastTap < 300) { zoomTo(zoomed.value ? 1 : 2.5); lastTap = 0 } else { lastTap = now }
  }
}
// the pointer of a mouse shows the part of the photo it points at: at the top of the window the top of the photo, at the bottom its bottom
const follow = (event: MouseEvent) => { if (!zoomed.value && pointers.size === 0 && root.value) { root.value.style.setProperty('--zy', Math.round(Math.max(0, Math.min(1, event.clientY / Math.max(1, window.innerHeight))) * 100) + '%') } }
const wheel = (event: WheelEvent) => { if (event.ctrlKey || zoomed.value) { event.preventDefault(); zoomTo(view.scale - event.deltaY / 200) } }
function key(event: KeyboardEvent) {
  if (event.key === 'Escape') { emit('close') }
  if (event.key === 'ArrowRight') { go(index.value + 1) }
  if (event.key === 'ArrowLeft') { go(index.value - 1) }
}
onMounted(() => { document.documentElement.style.overflow = 'hidden'; nextTick(() => { go(props.start, false); root.value?.focus() }) })
onBeforeUnmount(() => { document.documentElement.style.overflow = ''; if (fadeTimer) { clearTimeout(fadeTimer) } })
</script>

<template>
  <!-- drawn at the level of the page (not inside the column that opened it): always above the sticky header -->
  <Teleport to="body">
    <div ref="root" class="sf-zoom" role="dialog" aria-modal="true" :aria-label="name" tabindex="-1" @keydown="key">
      <button type="button" class="sf-zoom-bag" :aria-label="w('Panier')" @click="toCart"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2" /></svg><span v-if="cart.Count" class="sf-zoom-count">{{ cart.Count }}</span></button>
      <button type="button" class="sf-zoom-close" :aria-label="w('Fermer')" @click="emit('close')"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
      <div v-if="slides.length > 1" class="sf-zoom-thumbs">
        <button v-for="(item, n) in slides" :key="item.kind + item.src" type="button" :class="{ 'is-on': n === index, 'is-film': item.kind !== 'img' }" :aria-label="item.kind === 'img' ? w('Photo {a} sur {b}', { a: item.i + 1, b: images.length }) : w('Vidéo du produit')" :aria-current="n === index ? 'true' : undefined" @click="go(n)"><img v-if="item.kind === 'img' || images.length" :src="item.kind === 'img' ? item.src : images[0]" alt="" loading="lazy"><span v-if="item.kind !== 'img'" class="sf-gallery-play" aria-hidden="true">▶</span></button>
      </div>
      <div ref="track" class="sf-zoom-track" :class="{ 'is-zoomed': zoomed, 'is-fading': fading }" @scroll.passive="onScroll" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @wheel="wheel" @mousemove="follow">
        <div v-for="(item, n) in slides" :key="item.kind + item.src" class="sf-zoom-slide">
          <video v-if="item.kind === 'file'" class="sf-zoom-film" muted loop playsinline autoplay :aria-label="w('Vidéo du produit')"><source :src="item.src" :type="video?.MimeType || 'video/mp4'"></video>
          <span v-else-if="item.kind === 'vimeo'" class="sf-zoom-film is-vimeo"><iframe :src="item.src" :title="w('Vidéo du produit')" allow="autoplay; fullscreen; picture-in-picture" /></span>
          <img v-else :src="item.src" :alt="item.i === 0 ? name : ''" draggable="false" :style="n === index ? { transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')' } : undefined" @dblclick="zoomTo(zoomed ? 1 : 2.5)">
        </div>
      </div>
      <template v-if="slides.length > 1 && !zoomed">
        <button v-if="index > 0" type="button" class="sf-zoom-nav is-prev" :aria-label="w('Photo précédente')" @click="go(index - 1)">‹</button>
        <button v-if="index < slides.length - 1" type="button" class="sf-zoom-nav is-next" :aria-label="w('Photo suivante')" @click="go(index + 1)">›</button>
      </template>
    </div>
  </Teleport>
</template>
