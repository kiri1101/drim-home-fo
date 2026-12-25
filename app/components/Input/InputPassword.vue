<script setup lang="ts">
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'

defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ required: true })
defineProps<{ label: string, hint?: string, error?: string }>()

const id = useId()
useTypedText(id, model)
const shown = ref(false)
</script>

<template>
  <InputFrame :id="id" :label="label" :hint="hint" :error="error">
    <template #aside><slot name="aside" /></template>
    <template #default="{ describedBy, invalid }">
      <span :class="['input', 'password', { 'input--error': invalid }]">
        <InputText :id="id" v-model="model" :type="shown ? 'text' : 'password'" :invalid="invalid" :aria-describedby="describedBy" v-bind="$attrs" />
        <Button type="button" class="password__toggle" :aria-label="shown ? 'Masquer le mot de passe' : 'Afficher le mot de passe'" @click="shown = !shown">
          {{ shown ? 'Masquer' : 'Afficher' }}
        </Button>
      </span>
    </template>
  </InputFrame>
</template>

<style scoped>
.password {
  padding-right: 0;
}
.password__toggle {
  align-self: stretch;
  min-width: 44px;
  min-height: var(--tap-control);
  margin-block: -1px;
  padding: 0 var(--space-3);
  border: 0;
  background: transparent;
  color: var(--color-action);
  font: 600 var(--text-xs)/1 var(--font-ui);
  cursor: pointer;
}
.password__toggle:focus-visible {
  outline-offset: -2px;
}
</style>
