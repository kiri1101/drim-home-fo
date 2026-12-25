<script setup lang="ts">
const route = useRoute()
const { account, refresh } = useAccount()
const { blocked, errors, kind, notice, submit } = useSubmission()

const { token, email } = route.query
const link = typeof token === 'string' && token !== '' && typeof email === 'string' && email !== '' ? { token, email } : null

const password = ref('')
const confirmation = ref('')

function send(): void {
  void submit(async () => {
    await $fetch('/api/auth/password/reset', { method: 'POST', body: { ...link, password: password.value, password_confirmation: confirmation.value } })
    if (account.value !== null) {
      await refresh()
    }
    await navigateTo('/connexion?reinitialise=1', { replace: true })
  })
}

useSeoMeta({ title: 'Nouveau mot de passe · DrymHome' })
</script>

<template>
  <div>
    <TopNav variant="account" />
    <AuthCard v-if="link" title="Choisissez un nouveau mot de passe" :lede="`Pour le compte ${link.email}.`">
      <form ref="form" method="post" @submit.prevent="send">
        <InputPassword v-model="password" label="Nouveau mot de passe" hint="8 caractères minimum." :error="errors.password" autocomplete="new-password" minlength="8" required />
        <InputField v-model="confirmation" label="Confirmer le mot de passe" :error="errors.password_confirmation" type="password" autocomplete="new-password" required />
        <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
        <BaseButton v-if="kind === 'gate'" block to="/mot-de-passe-oublie">Demander un nouveau lien</BaseButton>
        <BaseButton variant="primary" type="submit" block :disabled="blocked">Enregistrer</BaseButton>
      </form>
    </AuthCard>
    <AuthCard v-else title="Lien incomplet">
      <p class="notice">Ce lien n’est pas complet. Demandez-en un nouveau depuis « Mot de passe oublié ».</p>
      <BaseButton block to="/mot-de-passe-oublie">Mot de passe oublié</BaseButton>
    </AuthCard>
  </div>
</template>
