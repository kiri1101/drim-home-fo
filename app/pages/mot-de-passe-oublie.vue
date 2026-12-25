<script setup lang="ts">
const { signInLink } = useAccountLinks()
const { blocked, errors, notice, submit } = useSubmission()

const email = ref('')
const sent = ref(false)

function send(): void {
  void submit(async () => {
    sent.value = false
    await $fetch('/api/auth/password/forgot', { method: 'POST', body: { email: email.value } })
    sent.value = true
  })
}

useSeoMeta({ title: 'Mot de passe oublié · DrymHome' })
</script>

<template>
  <div>
    <TopNav variant="account" />
    <AuthCard title="Mot de passe oublié" lede="Indiquez votre adresse e-mail : nous vous enverrons un lien pour choisir un nouveau mot de passe.">
      <form ref="form" method="post" @submit.prevent="send">
        <InputField v-model="email" label="Adresse e-mail" :error="errors.email" type="email" autocomplete="email" autocapitalize="none" inputmode="email" spellcheck="false" required />
        <BaseButton variant="primary" type="submit" block :disabled="blocked">Envoyer le lien</BaseButton>
        <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
        <p v-if="sent" class="notice" role="status"><span aria-hidden="true">✓</span> <span>Si un compte existe pour cette adresse, un lien vous a été envoyé. Il est valable 60 minutes ; pensez à regarder vos courriers indésirables.</span></p>
      </form>
      <div class="linkline"><NuxtLink :to="signInLink" class="link link--target">Retour à la connexion</NuxtLink></div>
    </AuthCard>
  </div>
</template>
