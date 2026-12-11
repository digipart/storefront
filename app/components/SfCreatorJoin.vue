<script setup lang="ts">
// « Devenir créateur »: the application a visitor sends to the shop (shown only when the shop takes applications). The team answers by e-mail with an invitation.
defineProps<{ creators: any }>()
const site = inject<Ref<any>>('sfSite')!
const w = useWords()
const form = reactive({ DisplayName: '', Email: '', Instagram: '', Tiktok: '', Message: '', Website: '' })
const busy = ref(false), error = ref(''), done = ref('')
async function submit() {
  if (busy.value) { return }
  busy.value = true; error.value = ''
  const socials = [{ Network: 'instagram', Url: form.Instagram.trim() }, { Network: 'tiktok', Url: form.Tiktok.trim() }].filter(s => s.Url)
  try {
    const answer = await $fetch<any>('/api/storefront/creator', { method: 'POST', query: { lang: site.value?.Route?.LanguageIsoCode || '', prefix: site.value?.Route?.Prefix || '' }, body: { Action: 'apply', DisplayName: form.DisplayName, Email: form.Email, Message: form.Message, Socials: socials, Website: form.Website } })
    if (answer.Error) { error.value = answer.Error } else { done.value = answer.Note || 'Merci, votre demande est bien reçue.' }
  } catch { error.value = 'L\'espace créateur ne répond pas, merci de réessayer.' } finally { busy.value = false }
}
</script>

<template>
  <div class="sf-creator-sign">
    <h1 class="sf-h">{{ w('Devenir créateur') }}</h1>
    <p class="sf-muted">{{ w('Présentez-vous : si votre univers nous ressemble, vous recevez une invitation par e-mail pour créer votre page.') }}</p>
    <p v-if="done" class="sf-form-done" role="status">{{ w(done) }}</p>
    <form v-else class="sf-form" @submit.prevent="submit">
      <p v-if="error" class="sf-form-error" role="alert">{{ w(error) }}</p>
      <label>{{ w('Votre nom ou votre pseudo') }}<input v-model="form.DisplayName" type="text" maxlength="120" required></label>
      <label>{{ w('Adresse e-mail') }}<input v-model="form.Email" type="email" autocomplete="email" maxlength="190" required></label>
      <label>{{ w('Votre Instagram (lien)') }}<input v-model="form.Instagram" type="url" maxlength="300" placeholder="https://instagram.com/…"></label>
      <label>{{ w('Votre TikTok (lien)') }}<input v-model="form.Tiktok" type="url" maxlength="300" placeholder="https://tiktok.com/@…"></label>
      <label>{{ w('Quelques mots sur vous') }}<textarea v-model="form.Message" rows="4" maxlength="2000" /></label>
      <label class="sf-sr" aria-hidden="true">Website<input v-model="form.Website" type="text" tabindex="-1" autocomplete="off"></label>
      <button type="submit" class="sf-btn" :disabled="busy">{{ w('Envoyer ma demande') }}</button>
    </form>
    <p class="sf-creator-sign-more"><a :href="creators.StudioUrl" rel="nofollow">{{ w('Déjà créateur ? Se connecter') }}</a></p>
  </div>
</template>
