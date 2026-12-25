<script setup lang="ts" generic="T extends { id: string; name: string }">
import InputSelect from './InputSelect.vue'

defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ required: true })
defineProps<{ label: string, options: T[], placeholder: string, error?: string }>()

const id = useId()
</script>

<template>
  <InputFrame :id="id" v-slot="{ invalid }" :label="label" :error="error">
    <InputSelect v-model="model" :label-id="id" :aria-labelledby="`${id}-label`" :options="options" :placeholder="placeholder" :invalid="invalid" :class="{ 'input--error': invalid }" v-bind="$attrs" />
  </InputFrame>
</template>
