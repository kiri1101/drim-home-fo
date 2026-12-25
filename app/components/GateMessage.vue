<script setup lang="ts">
defineProps<{ action: string }>()

const { blocked, notice, sent, resend } = useConfirmationLink()
</script>

<template>
  <div class="gate">
    <p>Confirmez votre adresse e-mail pour {{ action }}.</p>
    <p v-if="sent" role="status"><span aria-hidden="true">✓</span> Un nouveau lien vous a été envoyé.</p>
    <button v-else type="button" class="link link--target" :disabled="blocked" @click="resend">Renvoyer le lien</button>
    <p v-if="notice" role="alert">{{ notice }}</p>
  </div>
</template>

<style scoped>
.gate {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-3);
  border: 1px dashed var(--color-border-control);
  border-radius: var(--radius-input);
  background: var(--color-shell);
}
.gate p {
  margin: 0;
}
</style>
