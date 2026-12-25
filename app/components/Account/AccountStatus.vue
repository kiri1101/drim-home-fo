<script setup lang="ts">
import type { PublishingStatus } from '#shared/types/account'

defineProps<{ status: PublishingStatus, beingChecked?: boolean }>()

const COPY: Record<PublishingStatus, { label: string, text: string, next?: string }> = {
  awaiting_identity: {
    label: 'En attente de vérification',
    text: 'Vous pouvez préparer vos annonces. Elles seront publiées après la vérification de votre identité.',
  },
  enabled: { label: 'Publication active', text: 'Vos annonces peuvent être publiées.' },
  suspended: { label: 'Publication suspendue', text: 'La publication est désactivée sur votre compte. Le motif est dans l’e-mail que nous vous avons envoyé. Vos brouillons sont conservés.', next: 'Contactez-nous si vous pensez qu’il s’agit d’une erreur.' },
}
</script>

<template>
  <BaseCard as="section" :class="['status', { 'status--on': status === 'enabled' }]" aria-label="Votre statut d’agent">
    <span class="status__label">{{ COPY[status].label }}</span>
    <p>{{ COPY[status].text }}</p>
    <p v-if="COPY[status].next" class="fineprint">{{ COPY[status].next }}</p>
    <p v-if="beingChecked" class="fineprint">Vos documents sont en cours de vérification.</p>
    <div v-else-if="status === 'awaiting_identity'"><BaseButton to="/identite">Vérifier mon identité</BaseButton></div>
  </BaseCard>
</template>

<style scoped>
.status.card {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
  border-left: 4px solid var(--color-warning);
}
.status p {
  margin: 0;
}
.status__label {
  color: var(--color-warning);
  font-weight: 600;
}
.status--on.card {
  border-left-color: var(--color-ink);
}
.status--on .status__label {
  color: var(--color-ink);
}
</style>
