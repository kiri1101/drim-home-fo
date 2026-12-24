<script setup lang="ts">
import InputText from 'primevue/inputtext'

defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ required: true })
defineProps<{ label: string, hint?: string, error?: string, optional?: boolean }>()

const id = useId()
useTypedText(id, model)
</script>

<template>
  <InputFrame :id="id" v-slot="{ describedBy, invalid }" :label="label" :hint="hint" :error="error" :optional="optional">
    <InputText :id="id" v-model="model" class="input" :invalid="invalid" :aria-describedby="describedBy" v-bind="$attrs" />
  </InputFrame>
</template>
