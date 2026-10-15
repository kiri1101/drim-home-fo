<script setup lang="ts">
import type { LocationNode } from "#shared/types/api";
import InputSelect from "./Input/InputSelect.vue";

/**
 * Where to search: the neighbourhoods in French alphabetical order, with
 * "Tout Douala" as the empty choice. The model is the neighbourhood id. It
 * needs JavaScript, so it takes no part in a plain GET form.
 */
const model = defineModel<string>({ required: true });
const props = defineProps<{ neighbourhoods: LocationNode[] }>();
const sorted = computed(() =>
  [...props.neighbourhoods].sort((a, b) => a.name.localeCompare(b.name, "fr")),
);
</script>

<template>
  <input-select
    v-model="model"
    :options="sorted"
    ariaLabel="Quartier"
    placeholder="Tout Douala"
    selectionMessage="Quartier choisi"
  />
</template>
