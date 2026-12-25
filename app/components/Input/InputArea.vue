<script setup lang="ts">
import Textarea from 'primevue/textarea'

defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ required: true })
defineProps<{ label: string, hint?: string, error?: string, optional?: boolean }>()

const id = useId()
</script>

<template>
  <InputFrame :id="id" v-slot="{ describedBy, invalid }" :label="label" :hint="hint" :error="error" :optional="optional">
    <Textarea :id="id" v-model="model" class="input input--area" :invalid="invalid" :aria-describedby="describedBy" v-bind="$attrs" />
  </InputFrame>
</template>
