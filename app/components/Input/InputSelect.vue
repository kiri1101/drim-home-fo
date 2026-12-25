<script setup lang="ts" generic="T extends { id: string; name?: string }">
import Select from "primevue/select";

/**
 * The app's select: PrimeVue's Select, unstyled, with the `.input` look. The
 * model is the chosen option's id. `placeholder` names the empty choice and
 * puts it first in the list, as a native `<option value="">` did. An `option`
 * slot draws a row and the chosen value alike, so a label is written once; an
 * option drawn that way may leave `name` out, and its row is then named by
 * what the slot shows.
 */
const model = defineModel<string>({ required: true });
const props = withDefaults(
  defineProps<{ options: T[]; placeholder?: string }>(),
  { placeholder: undefined },
);
defineSlots<{ option?(props: { option: T }): unknown }>();

/**
 * PrimeVue reads an empty-string value as "nothing chosen" and would show no
 * selection, so the empty choice travels as ALL inside the Select and as "" out.
 */
const ALL = "all";
const rows = computed(() =>
  props.placeholder === undefined
    ? props.options
    : [{ id: ALL, name: props.placeholder }, ...props.options],
);
const choice = computed({
  get: () => (model.value === "" ? ALL : model.value),
  set: (id: string) => {
    model.value = id === ALL ? "" : id;
  },
});
const selected = computed(() =>
  props.options.find(option => option.id === model.value),
);

const PT = {
  label: { class: "locationfield__value" },
  dropdown: { class: "locationfield__chevron" },
  overlay: { class: "locationfield__panel" },
  listContainer: { class: "locationfield__scroll" },
  list: { class: "locationfield__list" },
  option: { class: "locationfield__option" },
  header: { class: "locationfield__search" },
  pcFilterContainer: { root: { class: "locationfield__filter" } },
  pcFilter: { root: { class: "input" } },
  pcFilterIconContainer: { root: { hidden: true } },
  emptyMessage: { class: "locationfield__option" },
};
</script>

<template>
  <Select
    v-model="choice"
    :options="rows"
    optionLabel="name"
    optionValue="id"
    scrollHeight="20rem"
    :focusOnHover="false"
    selectionMessage="Option choisie"
    emptySelectionMessage="Aucun choix"
    class="input w-full cursor-pointer"
    :pt="PT"
  >
    <template v-if="$slots.option" #option="{ option }">
      <template v-if="option.id === ALL">{{ option.name }}</template>
      <slot v-else name="option" :option="option" />
    </template>
    <template v-if="$slots.option" #value>
      <slot v-if="selected" name="option" :option="selected" />
      <template v-else>{{ placeholder }}</template>
    </template>
  </Select>
</template>

<style>
/* Not scoped: PrimeVue renders these parts itself, and teleports the panel to <body>. */
.locationfield__value {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.locationfield__value:focus-visible {
  outline: none;
}
.locationfield__chevron {
  display: flex;
  flex: none;
  align-items: center;
  color: var(--color-muted);
}
.locationfield__panel {
  --p-anchor-gutter: var(--space-1);
  overflow: hidden;
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  background: var(--color-surface);
  color: var(--color-ink);
  font-size: var(--text-sm);
  box-shadow: var(--shadow-overlay);
}
.locationfield__search {
  padding: var(--space-2);
  border-bottom: 1px solid var(--color-hairline);
}
.locationfield__scroll {
  overflow-y: auto;
}
.locationfield__list {
  margin: 0;
  padding: var(--space-1);
  list-style: none;
}
.locationfield__option {
  display: flex;
  align-items: center;
  min-height: 35px;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-chip);
  cursor: pointer;
}
.locationfield__option:hover {
  background: var(--color-shell);
}
.locationfield__option[data-p-focused="true"] {
  outline: 2px solid var(--color-action);
  outline-offset: -2px;
}
.locationfield__option[aria-selected="true"] {
  font-weight: 600;
  background: var(--color-action);
  color: var(--color-surface);
}
</style>
