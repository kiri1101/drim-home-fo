<script setup lang="ts">
import type { PublishingStatus } from '#shared/types/account'

defineProps<{ status: PublishingStatus }>()

const COPY: Record<PublishingStatus, { label: string, text: string, next?: string }> = {
  awaiting_identity: {
    label: 'En attente de vérification',
    text: 'Vous pouvez préparer vos annonces. Elles seront publiées après la vérification de votre identité.',
    next: 'L’envoi de votre pièce d’identité arrive bientôt sur cette page.',
  },
  enabled: { label: 'Publication active', text: 'Vos annonces peuvent être publiées.' },
  suspended: { label: 'Publication suspendue', text: 'Vos annonces ne peuvent pas être publiées pour l’instant.', next: 'Contactez-nous si vous pensez qu’il s’agit d’une erreur.' },
}
</script>

<template>
  <BaseCard as="section" :class="['status', { 'status--on': status === 'enabled' }]" aria-label="Votre statut d’agent">
    <span class="status__label">{{ COPY[status].label }}</span>
    <p>{{ COPY[status].text }}</p>
    <p v-if="COPY[status].next" class="fineprint">{{ COPY[status].next }}</p>
  </BaseCard>
</template>

<style scoped>
.status {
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
.status--on {
  border-left-color: var(--color-ink);
}
.status--on .status__label {
  color: var(--color-ink);
}
</style>
