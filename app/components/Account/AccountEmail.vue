<script setup lang="ts">
import type { UserPayload } from '#shared/types/account'

defineProps<{ user: UserPayload, confirmed: boolean }>()

const route = useRoute()
const { changeEmail } = useAccount()
const { blocked, errors, notice, submit } = useSubmission()

const section = useTemplateRef<HTMLElement>('section')
const editing = ref(false)
const email = ref('')
const password = ref('')
const sentTo = ref<string | null>(null)

function edit(): void {
  editing.value = true
  sentTo.value = null
}

function close(): void {
  editing.value = false
  email.value = ''
  password.value = ''
}

function send(): void {
  void submit(async () => {
    const address = email.value.trim()
    await changeEmail({ email: address, password: password.value })
    sentTo.value = address
    close()
  })
}

async function openFromLink(): Promise<void> {
  if (route.hash === '#adresse') {
    edit()
    await nextTick()
    section.value?.scrollIntoView({ block: 'start' })
    section.value?.querySelector<HTMLElement>('input')?.focus({ preventScroll: true })
  }
}
onMounted(openFromLink)
watch(() => route.hash, openFromLink)
</script>

<template>
  <section id="adresse" ref="section" class="panel" aria-labelledby="adresse-titre">
    <h2 id="adresse-titre">Adresse e-mail</h2>
    <div class="field__row">
      <span class="address">{{ user.email }} <span v-if="!confirmed" class="tag">Non confirmée</span></span>
      <button v-if="!editing" type="button" class="link link--target" @click="edit">Modifier</button>
    </div>
    <p v-if="sentTo" class="notice address" role="status"><span aria-hidden="true">✓</span> <span>Nous avons envoyé un lien à {{ sentTo }}. Votre adresse actuelle reste valable jusqu’à ce que vous l’ouvriez.</span></p>
    <p v-else-if="user.pending_email" class="fineprint address">En attente de confirmation : {{ user.pending_email }}</p>
    <form v-if="editing" ref="form" method="post" data-form="email" @submit.prevent="send">
      <InputField v-model="email" label="Nouvelle adresse e-mail" :error="errors.email" type="email" autocomplete="email" autocapitalize="none" inputmode="email" spellcheck="false" required />
      <InputPassword v-model="password" label="Mot de passe actuel" :error="errors.password" autocomplete="current-password" required />
      <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
      <div class="actions">
        <BaseButton variant="primary" type="submit" :disabled="blocked">Envoyer le lien</BaseButton>
        <BaseButton @click="close">Annuler</BaseButton>
      </div>
    </form>
  </section>
</template>

<style scoped>
.address {
  min-width: 0;
  overflow-wrap: anywhere;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
</style>
