<script setup lang="ts">
definePageMeta({ middleware: 'signed-out' })

const route = useRoute()
const { signIn } = useAccount()
const { forgotLink, signUpLink } = useAccountLinks()
const { blocked, errors, notice, submit } = useSubmission()

const email = ref('')
const password = ref('')

function send(): void {
  void submit(async () => {
    await signIn({ email: email.value, password: password.value })
    await navigateTo(safeReturnPath(route.query.retour))
  })
}

useSeoMeta({ title: 'Se connecter · DrymHome' })
</script>

<template>
  <div>
    <TopNav variant="account" />
    <AuthCard title="Se connecter" lede="Retrouvez vos favoris, vos visites et vos messages.">
      <template #brand>
        <p class="eyebrow">DrymHome</p>
        <h2>Des agents vérifiés, des visites enregistrées</h2>
        <ul>
          <li><TrustBadge label="Vérifié" />L’identité de chaque agent est contrôlée par une personne.</li>
          <li><TrustBadge label="Enregistré" />Chaque visite est confirmée par vous et par l’agent.</li>
          <li><TrustBadge label="Authentique" />Les avis viennent uniquement de personnes qui ont visité.</li>
        </ul>
      </template>

      <p v-if="route.query.reinitialise === '1'" class="notice" role="status"><span aria-hidden="true">✓</span> Votre mot de passe a été modifié. Connectez-vous.</p>
      <form ref="form" method="post" @submit.prevent="send">
        <InputField v-model="email" label="Adresse e-mail" :error="errors.email" type="email" autocomplete="email" autocapitalize="none" inputmode="email" spellcheck="false" required />
        <InputPassword v-model="password" label="Mot de passe" :error="errors.password" autocomplete="current-password" required>
          <template #aside><NuxtLink :to="forgotLink" class="link link--target">Mot de passe oublié ?</NuxtLink></template>
        </InputPassword>
        <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
        <BaseButton variant="primary" type="submit" block :disabled="blocked">Se connecter</BaseButton>
      </form>
      <p class="linkline">Pas encore de compte ? <NuxtLink :to="signUpLink" class="link">Créer un compte</NuxtLink></p>
    </AuthCard>
  </div>
</template>
