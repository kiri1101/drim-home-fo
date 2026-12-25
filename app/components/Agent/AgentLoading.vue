<script setup lang="ts">
defineProps<{ failure: string | null }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div v-if="failure" class="actions">
    <p class="notice" role="alert">{{ failure }}</p>
    <BaseButton @click="$emit('retry')">Réessayer</BaseButton>
  </div>
  <p v-else class="fineprint" role="status">Chargement…</p>
</template>
