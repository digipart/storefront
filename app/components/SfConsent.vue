<script setup lang="ts">
// The cookie banner: asks once what the visitor allows (audience measurement, marketing), and lets them change their mind (« Gérer les cookies », under the footer). Shown when the shop set a
// tracker and kept its banner (app/composables/useConsent.ts). Refusing is as easy as accepting.
const w = useWords()
const { consent, open, save } = useConsent()
const choosing = ref(false)
const analytics = ref(false)
const marketing = ref(false)
const shown = computed(() => !consent.value.decided || open.value)
const panel = ref<HTMLElement | null>(null)
function reopen() { analytics.value = consent.value.analytics; marketing.value = consent.value.marketing; choosing.value = true; open.value = true; nextTick(() => panel.value?.focus()) }
function choose() { analytics.value = consent.value.analytics; marketing.value = consent.value.marketing; choosing.value = true }
</script>

<template>
  <div class="sf-consent-more"><button type="button" @click="reopen">{{ w('Gérer les cookies') }}</button></div>
  <section v-if="shown" ref="panel" class="sf-consent" role="dialog" aria-modal="false" :aria-label="w('Vos choix sur les cookies')" tabindex="-1">
    <div class="sf-consent-text">
      <strong>{{ w('Vos choix sur les cookies') }}</strong>
      <p>{{ w('Nous utilisons des cookies pour mesurer l\'audience du site et vous proposer des contenus adaptés. Vous pouvez accepter, refuser ou choisir, et changer d\'avis à tout moment.') }}</p>
    </div>
    <div v-if="choosing" class="sf-consent-rows">
      <label><input type="checkbox" checked disabled><span><b>{{ w('Nécessaires') }}</b>{{ w('Le panier, la connexion, vos préférences : toujours actifs.') }}</span></label>
      <label><input v-model="analytics" type="checkbox"><span><b>{{ w('Mesure d\'audience') }}</b>{{ w('Savoir quelles pages sont vues, pour améliorer le site.') }}</span></label>
      <label><input v-model="marketing" type="checkbox"><span><b>{{ w('Marketing') }}</b>{{ w('Vous montrer des offres et des publicités qui vous correspondent.') }}</span></label>
    </div>
    <div class="sf-consent-actions">
      <button v-if="choosing" type="button" class="sf-btn" @click="save(analytics, marketing)">{{ w('Enregistrer mes choix') }}</button>
      <button v-else type="button" class="sf-btn is-outline" @click="choose">{{ w('Personnaliser') }}</button>
      <button type="button" class="sf-btn is-outline" @click="save(false, false)">{{ w('Tout refuser') }}</button>
      <button type="button" class="sf-btn" @click="save(true, true)">{{ w('Tout accepter') }}</button>
    </div>
  </section>
</template>
