<script setup lang="ts">
import type { OwnProperty } from '#shared/types/agent'

useSeoMeta({ title: 'Nouvelle annonce · DrymHome' })

const { data, failure, reload } = useOwnData(() => $fetch<{ data: OwnProperty[] }>('/api/agent/properties'))
watch(data, (now) => {
  if (now?.data.length === 0) {
    void navigateTo('/agent/biens/nouveau', { replace: true })
  }
})
</script>

<template>
  <AgentShell current="listings" to-do="préparer une annonce" narrow>
    <template #head><h1>Quel bien proposez-vous ?</h1></template>
    <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />
    <template v-else-if="data.data.length > 0">
      <div><BaseButton variant="primary" to="/agent/biens/nouveau">Un nouveau bien</BaseButton></div>
      <ul class="rows" aria-label="Vos biens">
        <li v-for="property in data.data" :key="property.id">
          <NuxtLink class="choice" :to="{ path: '/agent/annonces/nouvelle', query: { bien: property.id } }">
            <b>{{ property.title }}</b>
            <span class="fineprint">{{ property.property_type.name }} · {{ property.location.name }}</span>
          </NuxtLink>
        </li>
      </ul>
    </template>
  </AgentShell>
</template>

<style scoped>
.choice {
  display: grid;
  gap: 2px;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-card);
  background: var(--color-surface);
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;
}
.choice:hover {
  border-color: var(--color-ink);
}
</style>
