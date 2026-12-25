<script setup lang="ts">
const props = defineProps<{
  id: string
  label: string
  hint?: string
  error?: string
  optional?: boolean
}>()

const describedBy = computed(() =>
  [props.hint && `${props.id}-hint`, props.error && `${props.id}-error`].filter(Boolean).join(' ') || undefined,
)
</script>

<template>
  <div class="field">
    <div class="field__row">
      <label :id="`${id}-label`" :for="id" class="field__label">
        {{ label }}<span v-if="optional" class="field__hint"> (facultatif)</span>
      </label>
      <slot name="aside" />
    </div>
    <slot :described-by="describedBy" :invalid="error !== undefined" />
    <span v-if="hint" :id="`${id}-hint`" class="field__hint">{{ hint }}</span>
    <span v-if="error" :id="`${id}-error`" class="field__error">{{ error }}</span>
  </div>
</template>
