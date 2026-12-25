<script setup lang="ts">
const COPY = new Map([
  ['success', { title: 'Adresse confirmée', lede: 'Vous pouvez maintenant enregistrer des annonces, demander des visites et écrire aux agents.' }],
  ['already-verified', { title: 'Votre adresse est déjà confirmée', lede: 'Vous n’avez rien d’autre à faire.' }],
])
const INVALID = { title: 'Ce lien n’est plus valide', lede: 'Il a expiré ou a déjà été utilisé. Demandez-en un nouveau : il arrive en quelques instants.' }

const route = useRoute()
const { account, resendConfirmation } = useAccount()
const { blocked, notice, submit } = useSubmission()

const status = computed(() => String(route.query.status))
const confirmed = computed(() => COPY.get(status.value))
const copy = computed(() => confirmed.value ?? INVALID)
const comeBackTo = safeReturnPath(useContinuePath().value)
const sent = ref(false)

function resend(): void {
  void submit(async () => {
    sent.value = false
    await resendConfirmation()
    sent.value = true
  })
}

useSeoMeta({ title: () => `${copy.value.title} · DrymHome` })
</script>

<template>
  <div>
    <TopNav variant="account" />
    <AuthCard :title="copy.title" :lede="copy.lede">
      <BaseButton v-if="account === null" variant="primary" block :to="withReturnPath('/connexion', comeBackTo)">Se connecter</BaseButton>
      <BaseButton v-else-if="confirmed" variant="primary" block :to="comeBackTo">Continuer</BaseButton>
      <BaseButton v-else block :disabled="blocked" @click="resend">Recevoir un nouveau lien</BaseButton>
      <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
      <p v-if="sent" class="notice" role="status"><span aria-hidden="true">✓</span> Un nouveau lien vous a été envoyé.</p>
    </AuthCard>
  </div>
</template>
