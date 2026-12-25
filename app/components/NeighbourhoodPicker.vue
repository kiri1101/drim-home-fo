<script setup lang="ts">
import type { LocationNode } from '#shared/types/api'
import AutoComplete, { type AutoCompleteCompleteEvent } from 'primevue/autocomplete'

const MAX_PROPOSALS = 5
const MAX_PROPOSAL_LENGTH = 100

interface Areas { zones: string[], proposals: string[] }

const model = defineModel<Areas>({ required: true })
const props = defineProps<{ neighbourhoods: LocationNode[], error?: string, unavailable?: boolean }>()

const id = useId()
const typed = ref('')
const suggestions = ref<LocationNode[]>([])
const proposing = ref(false)
const proposal = ref('')
const full = computed(() => model.value.proposals.length >= MAX_PROPOSALS)

const chosen = computed({
  get: () => model.value.zones.flatMap(zone => props.neighbourhoods.find(node => node.id === zone) ?? []),
  set: (nodes: LocationNode[]) => {
    model.value = { ...model.value, zones: nodes.map(node => node.id) }
  },
})

function suggest({ query }: AutoCompleteCompleteEvent): void {
  typed.value = query
  suggestions.value = props.neighbourhoods
    .filter(node => !model.value.zones.includes(node.id) && neighbourhoodMatches(node, query))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

function keepFormOpen(event: KeyboardEvent): void {
  if (event.target instanceof HTMLInputElement) {
    event.preventDefault()
  }
}

function addProposal(): void {
  const name = proposal.value.trim()
  proposal.value = ''
  if (foldName(name) === '' || full.value || model.value.proposals.some(known => foldName(known) === foldName(name))) {
    return
  }
  model.value = { ...model.value, proposals: [...model.value.proposals, name] }
}

function removeProposal(name: string): void {
  model.value = { ...model.value, proposals: model.value.proposals.filter(known => known !== name) }
}

defineExpose({ addProposal })

const PT = {
  inputMultiple: { class: 'picker__chips' },
  inputChip: { class: 'picker__entry' },
  overlay: { class: 'picker__overlay' },
  listContainer: { class: 'picker__scroll' },
  list: { class: 'picker__list' },
  option: { class: 'picker__option' },
  emptyMessage: { class: 'picker__none' },
}
</script>

<template>
  <div class="picker">
    <InputFrame :id="id" v-slot="{ describedBy, invalid }" label="Vos quartiers" :error="error">
      <AutoComplete
        v-model="chosen"
        multiple
        auto-option-focus
        force-selection
        :input-id="id"
        :aria-labelledby="`${id}-label`"
        :suggestions="suggestions"
        option-label="name"
        data-key="id"
        :delay="100"
        scroll-height="16rem"
        :invalid="invalid"
        empty-search-message="Aucun quartier trouvé"
        search-message="{0} quartiers proposés"
        selection-message="{0} quartiers choisis"
        empty-selection-message="Aucun quartier choisi"
        :class="['picker__box', { 'input--error': invalid }]"
        input-class="picker__typed"
        :pt="{ ...PT, input: { 'aria-describedby': describedBy } }"
        @complete="suggest"
        @keydown.enter="keepFormOpen"
      >
        <template #chip="{ value, removeCallback }">
          <BaseChip :aria-label="`Retirer ${value.name}`" @click="removeCallback">{{ value.name }} <i class="pi pi-times" aria-hidden="true" /></BaseChip>
        </template>
        <template #option="{ option }">
          <span>{{ option.name }}</span>
          <span v-if="matchingAlias(option, typed)" class="field__hint">aussi écrit « {{ matchingAlias(option, typed) }} »</span>
        </template>
      </AutoComplete>
    </InputFrame>

    <p v-if="unavailable" class="fineprint">La liste des quartiers est momentanément indisponible. Vous pouvez proposer le vôtre.</p>

    <div v-if="model.proposals.length > 0" class="chips">
      <BaseChip v-for="name in model.proposals" :key="name" class="chip--proposed" :aria-label="`Retirer ${name}`" @click="removeProposal(name)">{{ name }} <span class="tag">proposé</span> <i class="pi pi-times" aria-hidden="true" /></BaseChip>
    </div>
    <p v-if="model.proposals.length > 0" class="field__hint">Un quartier proposé est ajouté à la liste après vérification.</p>

    <button v-if="!proposing" type="button" class="link link--target picker__missing" @click="proposing = true">Mon quartier n’est pas dans la liste</button>
    <div v-else-if="!full" class="picker__proposal">
      <InputField v-model="proposal" label="Nom de votre quartier" hint="Nous vérifierons ce nom avant de l’ajouter à la liste." :maxlength="MAX_PROPOSAL_LENGTH" autocomplete="off" @keydown.enter.prevent="addProposal" />
      <BaseButton @click="addProposal">Ajouter</BaseButton>
    </div>
    <p v-else class="fineprint">Vous pouvez proposer {{ MAX_PROPOSALS }} quartiers au maximum.</p>

    <span class="fineprint">Liste des quartiers © contributeurs OpenStreetMap</span>
  </div>
</template>

<style>
.picker {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-2);
}
.picker__box {
  display: block;
  padding: var(--space-1) var(--space-2);
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-input);
  background: var(--color-surface);
}
.picker__box.input--error {
  border-color: var(--color-danger);
}
.picker__box:focus-within {
  outline: 2px solid var(--color-action);
  outline-offset: 2px;
}
.picker__chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}
.picker__chips:focus-visible,
.picker__typed:focus-visible {
  outline: none;
}
.picker .chip {
  max-width: 100%;
  overflow-wrap: anywhere;
  white-space: normal;
  color: var(--color-ink);
}
.picker .chip:hover {
  color: var(--color-surface);
}
.picker .chip .pi {
  font-size: 0.75em;
}
.picker .chip--proposed {
  border-style: dashed;
}
.picker .chip--proposed:hover .tag {
  color: inherit;
}
.picker__entry {
  flex: 1 1 8ch;
  min-width: 8ch;
}
.picker__typed {
  width: 100%;
  min-height: var(--tap-control);
  padding: 0 var(--space-1);
  border: 0;
  background: transparent;
  color: var(--color-ink);
  font: inherit;
}
.picker__missing {
  justify-self: start;
}
.picker__proposal {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-2);
  justify-items: start;
}
.picker__proposal > .field {
  width: 100%;
}
.picker__overlay {
  overflow: hidden;
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: var(--shadow-overlay);
}
.picker__scroll {
  overflow-y: auto;
}
.picker__list {
  margin: 0;
  padding: var(--space-1);
  list-style: none;
}
.picker__option,
.picker__none {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: var(--tap-control);
  padding: 0 var(--space-3);
  border-radius: var(--radius-chip);
}
.picker__option {
  cursor: pointer;
}
.picker__option:hover,
.picker__option[data-p-focused="true"] {
  background: var(--color-shell);
}
</style>
