<script setup lang="ts">
const model = defineModel<File | null>({ required: true })
const props = defineProps<{ label: string, add: string, hint: string, types: readonly string[], maxMb: number, error?: string }>()

const id = useId()
const problem = computed(() => (model.value && fileProblem(model.value, props.types, props.maxMb)) ?? undefined)

async function choose(file: File | null): Promise<void> {
  model.value = file
  await nextTick()
  document.getElementById(id)?.focus()
}
</script>

<template>
  <InputFrame :id="id" v-slot="{ describedBy, invalid }" :label="label" :error="problem ?? error">
    <div v-if="model" class="fileline">
      <span>{{ model.name }} · {{ fileSizeLabel(model.size) }}</span>
      <button :id="id" type="button" class="link link--target" :aria-label="`Changer, ${label}`" :aria-invalid="invalid || undefined" :aria-describedby="describedBy" @click="choose(null)">Changer</button>
    </div>
    <FileDrop v-else :button-id="id" :label="add" :hint="hint" :types="types" :invalid="invalid" :labelled-by="`${id}-label`" :described-by="describedBy" @pick="choose($event[0] ?? null)" />
  </InputFrame>
</template>

<style scoped>
.fileline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  overflow-wrap: anywhere;
}
.fileline > span {
  min-width: 0;
}
</style>
