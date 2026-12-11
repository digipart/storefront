<script setup lang="ts">
// A creator of the shop in a list: the photo, the name, the line under it.
defineProps<{ creator: any }>()
</script>

<template>
  <a :href="creator.Url" class="sf-creator-card">
    <span class="sf-creator-card-pic"><img v-if="creator.Banner || creator.Avatar" :src="creator.Banner || creator.Avatar" alt="" loading="lazy" decoding="async"></span>
    <span class="sf-creator-avatar is-small"><img v-if="creator.Avatar" :src="creator.Avatar" alt="" loading="lazy" decoding="async"><i v-else aria-hidden="true">{{ creator.Name.slice(0, 1) }}</i></span>
    <strong>{{ creator.Name }}</strong>
    <span v-if="creator.Tagline" class="sf-muted">{{ creator.Tagline }}</span>
  </a>
</template>
