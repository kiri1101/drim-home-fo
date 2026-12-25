<script setup lang="ts">
import InputText from 'primevue/inputtext'

defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ required: true })
defineProps<{ label: string, unit: string, hint?: string, error?: string, optional?: boolean }>()

const id = useId()
</script>

<template>
  <InputFrame :id="id" v-slot="{ describedBy, invalid }" :label="label" :hint="hint" :error="error" :optional="optional">
    <span :class="['input', { 'input--error': invalid }]">
      <InputText :id="id" v-model="model" inputmode="decimal" autocomplete="off" :invalid="invalid" :aria-describedby="describedBy" v-bind="$attrs" />
      <span class="input__aside">{{ unit }}</span>
    </span>
  </InputFrame>
</template>
