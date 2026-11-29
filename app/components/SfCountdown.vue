<script setup lang="ts">
// Days, hours, minutes and seconds until a date (the reopening of a closed site, the end of a sale): counted in the browser, so the page kept for everyone stays the same.
const props = defineProps<{ at: string, size?: number, lang?: string, weight?: string | number, separators?: boolean, labels?: boolean, hideDays?: boolean }>()
const emit = defineEmits<{ over: [] }>()
const now = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const left = computed(() => { const end = Date.parse(props.at); return Number.isNaN(end) ? 0 : Math.max(0, Math.floor((end - now.value) / 1000)) })
const tick = () => { now.value = Date.now(); if (left.value === 0) { clearInterval(timer); emit('over') } }
onMounted(() => { tick(); if (left.value > 0) { timer = setInterval(tick, 1000) } })
onBeforeUnmount(() => clearInterval(timer))
const words = computed(() => (props.lang === 'en' ? ['days', 'hours', 'minutes', 'seconds'] : props.lang === 'de' ? ['Tage', 'Stunden', 'Minuten', 'Sekunden'] : ['jours', 'heures', 'minutes', 'secondes']))
const cells = computed(() => {
  const s = left.value
  const all = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60].map((value, index) => ({ value: now.value ? String(value).padStart(2, '0') : '--', label: words.value[index] }))
  return props.hideDays && now.value && all[0]!.value === '00' ? all.slice(1) : all
})
</script>

<template>
  <div class="sf-countdown" :class="{ 'has-separators': separators }" role="timer" :style="{ '--cd': (size || 36) + 'px', '--cd-weight': weight || undefined }">
    <template v-for="(cell, i) in cells" :key="cell.label">
      <span v-if="separators && i" class="sf-countdown-sep" aria-hidden="true">:</span>
      <span class="sf-countdown-cell"><b>{{ cell.value }}</b><small v-if="labels !== false">{{ cell.label }}</small></span>
    </template>
  </div>
</template>
