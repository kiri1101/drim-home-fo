<script setup lang="ts">
definePageMeta({ middleware: ['signed-in', 'agent'], key: 'annonce' })

const route = useRoute()
const listingId = computed(() => isUuid(route.params.id) ? route.params.id : null)
const propertyId = computed(() => isUuid(route.query.bien) ? route.query.bien : null)
</script>

<template>
  <AgentPropertyChoice v-if="route.params.id === 'nouvelle' && propertyId === null" />
  <AgentOffer v-else :opened-listing="listingId" :opened-property="propertyId" />
</template>
