<script setup lang="ts">
// The announcement bar: its announcements one after the other (fade, slide sideways, or up), each staying the time the shop chose, paused under the pointer and for visitors who asked for less
// motion; arrows when the shop wants them; a cross when the visitor may close it (remembered for the visit). « Bandeau continu » (`marquee`): all of them in a row, repeated across the bar, moving
// without end to the left or the right at the pace the shop set, each with its link.
const props = defineProps<{ blocks: any[], settings: any }>()
const w = useWords()
const s = computed(() => props.settings || {})
const site = inject<Ref<any>>('sfSite', ref(null))
// a countdown whose date has passed leaves the bar (or shows its own text); a preview keeps it to be seen
const ended = ref<string[]>([])
const isTimer = (b: any) => b.Type === 'notice_countdown'
const running = (b: any) => { const end = Date.parse(String(b.Settings?.EndAt || '')); return !Number.isNaN(end) && end > Date.now() && !ended.value.includes(String(b.Id)) }
const list = computed(() => (props.blocks || []).filter((b: any) => {
  if (!isTimer(b)) { return !!b.Texts?.Text }
  return !!site.value?.Preview || running(b) || (b.Settings?.WhenOver === 'text' && !!b.Texts?.OverText)
}))
const showsTimer = (b: any) => isTimer(b) && (running(b) || (!!site.value?.Preview && b.Settings?.WhenOver !== 'text'))
const at = ref(0)
const effect = computed(() => (['fade', 'slide', 'up', 'marquee'].includes(String(s.value.Effect)) ? String(s.value.Effect) : 'fade'))
const marquee = computed(() => effect.value === 'marquee')
// the band: a round of the announcements repeated `rounds` times makes one half, the run holds two halves and moves by one half, so it never shows its end
const band = ref<HTMLElement | null>(null)
const rounds = ref(4)
const seconds = ref(30)
function measure() {
  const run = band.value?.querySelector<HTMLElement>('.sf-announce-run'), box = band.value
  if (!run || !box) { return }
  const round = run.scrollWidth / (2 * rounds.value)
  if (round <= 0) { return }
  const need = Math.max(1, Math.ceil(box.clientWidth / round) + 1)
  if (need !== rounds.value) { rounds.value = need; nextTick(measure); return }
  seconds.value = (round * rounds.value) / Math.max(10, Number(s.value.MarqueeSpeed) || 50)
}
const speed = computed(() => Math.max(200, Math.min(1500, Number(s.value.Speed) || 600)))
const closed = ref(false)
const hover = ref(false)
let timer: ReturnType<typeof setInterval> | null = null
const go = (step: number) => { const n = list.value.length; if (n) { at.value = (at.value + step + n) % n } }
onMounted(() => {
  try { closed.value = sessionStorage.getItem('sf-announce-closed') === '1' && !!s.value.Closable } catch { /* no storage */ }
  if (marquee.value) { nextTick(measure); window.addEventListener('resize', measure); return }
  if (list.value.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { return }
  timer = setInterval(() => { if (!(hover.value && s.value.PauseHover !== false) && !document.hidden) { go(1) } }, Math.max(2, Number(s.value.Interval) || 4) * 1000)
})
onBeforeUnmount(() => { if (timer) { clearInterval(timer) } window.removeEventListener('resize', measure) })
function close() { closed.value = true; try { sessionStorage.setItem('sf-announce-closed', '1') } catch { /* no storage */ } }
</script>

<template>
  <div v-if="list.length && !closed" class="sf-announce" :class="'is-' + effect" :style="{ textAlign: s.Align || 'center', fontSize: (s.TextSize || 12) + 'px', textTransform: s.TextCase === 'uppercase' ? 'uppercase' : undefined, '--speed': speed + 'ms' }" @mouseenter="hover = true" @mouseleave="hover = false">
    <button v-if="s.Arrows && list.length > 1 && !marquee" type="button" class="sf-announce-arrow is-prev" :aria-label="w('Annonce précédente')" @click="go(-1)">‹</button>
    <div v-if="marquee" ref="band" class="sf-announce-band" :class="{ 'is-right': s.Direction === 'right', 'is-paused': hover && s.PauseHover !== false }" :style="{ '--mq-gap': Math.max(16, Math.min(240, Number(s.MarqueeGap) || 96)) + 'px', '--mq-time': seconds.toFixed(1) + 's' }">
      <div class="sf-announce-run">
        <template v-for="copy in rounds * 2" :key="copy">
          <component :is="b.Settings?.Url ? 'a' : 'span'" v-for="b in list" :key="b.Id" :href="b.Settings?.Url || undefined" class="sf-announce-mq" :aria-hidden="copy > 1 ? 'true' : undefined" :tabindex="copy > 1 && b.Settings?.Url ? -1 : undefined"><span v-if="showsTimer(b)" class="sf-ann-cd" :class="{ 'is-two': b.Settings?.Lines !== 'one', 'is-bold': b.Settings?.Bold !== false }"><span>{{ b.Texts.Text }}</span><SfAnnounceTimer :at="b.Settings.EndAt" :format="b.Settings.Format" :lang="site?.Route?.LanguageIsoCode" @over="ended.push(String(b.Id))" /></span><template v-else>{{ isTimer(b) ? b.Texts.OverText : b.Texts.Text }}</template></component>
        </template>
      </div>
    </div>
    <div v-else class="sf-announce-track" aria-live="polite">
      <component :is="b.Settings?.Url ? 'a' : 'span'" v-for="(b, i) in list" :key="b.Id" :href="b.Settings?.Url || undefined" class="sf-announce-item" :class="{ 'is-on': i === at, 'is-before': i < at }" :aria-hidden="i !== at ? 'true' : undefined" :tabindex="i !== at && b.Settings?.Url ? -1 : undefined"><span v-if="showsTimer(b)" class="sf-ann-cd" :class="{ 'is-two': b.Settings?.Lines !== 'one', 'is-bold': b.Settings?.Bold !== false }"><span>{{ b.Texts.Text }}</span><SfAnnounceTimer :at="b.Settings.EndAt" :format="b.Settings.Format" :lang="site?.Route?.LanguageIsoCode" @over="ended.push(String(b.Id))" /></span><template v-else>{{ isTimer(b) ? b.Texts.OverText : b.Texts.Text }}</template></component>
    </div>
    <button v-if="s.Arrows && list.length > 1 && !marquee" type="button" class="sf-announce-arrow is-next" :aria-label="w('Annonce suivante')" @click="go(1)">›</button>
    <button v-if="s.Closable" type="button" class="sf-announce-close" :aria-label="w('Fermer')" @click="close">✕</button>
  </div>
</template>
