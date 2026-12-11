<script setup lang="ts">
// The products a creator chooses among those of the shop: a search, the chosen ones in their order (drag or move up, remove). `ids` is the list; `products` what is known of each (name, photo).
const props = defineProps<{ ids: number[], products: Record<number, any>, max?: number }>()
const emit = defineEmits<{ 'update:ids': [ids: number[]], known: [product: any] }>()
const site = inject<Ref<any>>('sfSite')!
const w = useWords()
const term = ref(''), found = ref<any[]>([]), searching = ref(false), asked = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined, turn = 0
const full = computed(() => props.ids.length >= (props.max || 60))
function search() {
  clearTimeout(timer)
  const q = term.value.trim()
  if (q.length < 2) { found.value = []; asked.value = false; return }
  timer = setTimeout(async () => {
    const mine = ++turn
    searching.value = true
    try {
      const answer = await $fetch<any>('/api/storefront/search', { query: { q, size: 12, lang: site.value?.Route?.LanguageIsoCode || '', prefix: site.value?.Route?.Prefix || '' } })
      if (mine === turn) { found.value = answer.Products || []; asked.value = true }
    } catch { if (mine === turn) { found.value = []; asked.value = true } } finally { if (mine === turn) { searching.value = false } }
  }, 300)
}
function add(product: any) { if (!props.ids.includes(product.Id) && !full.value) { emit('known', product); emit('update:ids', [...props.ids, product.Id]) } }
const remove = (id: number) => emit('update:ids', props.ids.filter(n => n !== id))
function move(id: number, by: number) {
  const list = [...props.ids], at = list.indexOf(id), to = at + by
  if (at < 0 || to < 0 || to >= list.length) { return }
  list.splice(at, 1); list.splice(to, 0, id); emit('update:ids', list)
}
// drag a chosen piece onto another to change the order (the arrows stay for the keyboard and the phone)
const held = ref(0)
function over(id: number) {
  if (!held.value || held.value === id) { return }
  const list = props.ids.filter(n => n !== held.value), at = list.indexOf(id), from = props.ids.indexOf(held.value), to = props.ids.indexOf(id)
  list.splice(from < to ? at + 1 : at, 0, held.value); emit('update:ids', list)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="sf-creator-picker">
    <label>{{ w('Chercher une pièce de la boutique') }}<input v-model="term" type="search" maxlength="80" :placeholder="w('Nom ou référence')" @input="search"></label>
    <p v-if="searching" class="sf-muted">{{ w('Chargement…') }}</p>
    <p v-else-if="asked && !found.length" class="sf-muted">{{ w('Aucune pièce trouvée.') }}</p>
    <ul v-if="found.length" class="sf-creator-found">
      <li v-for="item in found" :key="item.Id">
        <img v-if="item.Images?.[0]" :src="item.Images[0]" alt="" loading="lazy"><span>{{ item.Name }}</span>
        <button type="button" class="sf-btn is-outline" :disabled="ids.includes(item.Id) || full" @click="add(item)">{{ w(ids.includes(item.Id) ? 'Ajoutée' : 'Ajouter') }}</button>
      </li>
    </ul>
    <p v-if="full" class="sf-muted">{{ w('Vous avez atteint le nombre maximum de pièces.') }}</p>
    <ol v-if="ids.length" class="sf-creator-chosen">
      <li v-for="(id, i) in ids" :key="id" draggable="true" :class="{ 'is-held': held === id }" :title="w('Glissez pour changer l\'ordre')" @dragstart="held = id" @dragend="held = 0" @dragover.prevent="over(id)" @drop.prevent>
        <img v-if="products[id]?.Images?.[0]" :src="products[id].Images[0]" alt="" loading="lazy"><span>{{ products[id]?.Name || w('Pièce qui n\'est plus en vente') }}</span>
        <slot name="item" :id="id" />
        <button type="button" :disabled="i === 0" :aria-label="w('Monter')" @click="move(id, -1)">↑</button>
        <button type="button" :disabled="i === ids.length - 1" :aria-label="w('Descendre')" @click="move(id, 1)">↓</button>
        <button type="button" :aria-label="w('Retirer')" @click="remove(id)">✕</button>
      </li>
    </ol>
  </div>
</template>
