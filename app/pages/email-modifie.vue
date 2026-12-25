<script setup lang="ts">
const ACCOUNT = { label: 'Mon compte', to: '/compte' }
const COPY = new Map([
  ['success', { title: 'Votre adresse a été modifiée', lede: 'Vous vous connectez désormais avec votre nouvelle adresse.', action: ACCOUNT }],
  ['cancelled', { title: 'Le changement d’adresse a été annulé', lede: 'Votre adresse reste la même. Si vous n’avez pas demandé ce changement, choisissez un nouveau mot de passe.', action: { label: 'Changer mon mot de passe', to: '/mot-de-passe-oublie' } }],
  ['unavailable', { title: 'Cette adresse n’est plus disponible', lede: 'Votre adresse n’a pas changé. Vous pouvez en choisir une autre depuis votre compte.', action: ACCOUNT }],
])
const INVALID = { title: 'Ce lien n’est plus valide', lede: 'Il a expiré ou a déjà été utilisé. Pour changer d’adresse, recommencez depuis votre compte.', action: ACCOUNT }

const route = useRoute()
const copy = computed(() => COPY.get(String(route.query.status)) ?? INVALID)

useSeoMeta({ title: () => `${copy.value.title} · DrymHome` })
</script>

<template>
  <div>
    <TopNav variant="account" />
    <AuthCard :title="copy.title" :lede="copy.lede">
      <BaseButton :variant="route.query.status === 'success' ? 'primary' : 'default'" block :to="copy.action.to">{{ copy.action.label }}</BaseButton>
    </AuthCard>
  </div>
</template>
