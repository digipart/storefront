<script setup lang="ts">
// The creators of the shop (/creators): one card each, the way to « Devenir créateur » when the shop takes applications, and the way in for a creator.
defineProps<{ creators: any }>()
const w = useWords()
</script>

<template>
  <div class="sf-creators">
    <header class="sf-creators-head">
      <h1 class="sf-h">{{ w('Nos créateurs') }}</h1>
      <p class="sf-muted">{{ w('Leurs looks, leurs pièces favorites, leur façon de les porter.') }}</p>
    </header>
    <p v-if="!creators.List.length" class="sf-muted sf-creators-none">{{ w('Les premières pages arrivent bientôt.') }}</p>
    <div v-else class="sf-creators-grid"><SfCreatorCard v-for="creator in creators.List" :key="creator.Id" :creator="creator" /></div>
    <footer class="sf-creators-foot">
      <a v-if="creators.JoinUrl" :href="creators.JoinUrl" class="sf-btn">{{ w('Devenir créateur') }}</a>
      <a :href="creators.StudioUrl" class="sf-btn is-link" rel="nofollow">{{ w('Espace créateur') }}</a>
    </footer>
  </div>
</template>
