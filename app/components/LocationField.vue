<script setup lang="ts">
import type { LocationNode } from '#shared/types/api'

/**
 * Where to search. A native select: thirteen neighbourhoods need no type-ahead
 * (drim-home-fo#9). `name` lets it take part in the home page's plain GET form.
 */
const model = defineModel<string>({ required: true })
const props = withDefaults(defineProps<{ neighbourhoods: LocationNode[], name?: string }>(), { name: undefined })
const sorted = computed(() => [...props.neighbourhoods].sort((a, b) => a.name.localeCompare(b.name, 'fr')))
</script>

<template>
  <label class="input topnav__search">
    <span class="visually-hidden">Quartier</span>
    <select v-model="model" :name="name">
      <option value="">Tout Douala</option>
      <option v-for="hood in sorted" :key="hood.id" :value="hood.id">{{ hood.name }}</option>
    </select>
  </label>
</template>

<style scoped>
.topnav__search{width:100%}
</style>
