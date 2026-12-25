<script setup lang="ts">
const { details } = useAccount()
const { blocked, notice, sent, resend } = useConfirmationLink()
</script>

<template>
  <div class="banner">
    <p>
      <b>Confirmez votre adresse e-mail.</b>
      <template v-if="details"> Nous avons envoyé un lien à <span class="banner__address">{{ details.email }}</span>.</template>
      <template v-else> Nous vous avons envoyé un lien.</template>
    </p>
    <p v-if="sent" role="status"><span aria-hidden="true">✓</span> Un nouveau lien vous a été envoyé.</p>
    <p v-if="notice" role="alert">{{ notice }}</p>
    <div class="banner__actions">
      <BaseButton v-if="!sent" :disabled="blocked" @click="resend">Renvoyer</BaseButton>
      <NuxtLink :to="{ path: '/compte', hash: '#adresse' }" class="link link--target">Ce n’est pas la bonne adresse ?</NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-hairline);
  background: color-mix(in srgb, var(--color-warning) 9%, var(--color-surface));
}
.banner p {
  margin: 0;
}
.banner__address {
  overflow-wrap: anywhere;
}
.banner__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
  margin-left: auto;
}
@media (max-width: 767.98px) {
  .banner__actions {
    margin-left: 0;
  }
}
</style>
