<script setup lang="ts">
// The time left in an announcement: « 12:28:31 » or « 12 h 28 min 31 s », days before when some are left (« 2 j 12:28:31 »). Counted in the browser; `over` once it reaches zero.
const props = defineProps<{ at: string, format?: string, lang?: string }>()
const emit = defineEmits<{ over: [] }>()
const now = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const left = computed(() => { const end = Date.parse(props.at); return Number.isNaN(end) ? 0 : Math.max(0, Math.floor((end - now.value) / 1000)) })
const tick = () => { now.value = Date.now(); if (left.value === 0) { clearInterval(timer); emit('over') } }
onMounted(() => { tick(); if (left.value > 0) { timer = setInterval(tick, 1000) } })
onBeforeUnmount(() => clearInterval(timer))
const day = computed(() => (props.lang === 'en' ? 'd' : props.lang === 'de' ? 'T' : 'j'))
const text = computed(() => {
  if (!now.value) { return props.format === 'units' ? '-- h -- min -- s' : '--:--:--' }
  const s = left.value, d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, sec = s % 60, two = (n: number) => String(n).padStart(2, '0')
  return (d ? d + ' ' + day.value + ' ' : '') + (props.format === 'units' ? h + ' h ' + two(m) + ' min ' + two(sec) + ' s' : two(h) + ':' + two(m) + ':' + two(sec))
})
</script>

<template>
  <span class="sf-ann-timer" role="timer">{{ text }}</span>
</template>
