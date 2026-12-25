<script setup lang="ts">
import FileUpload from 'primevue/fileupload'

const props = defineProps<{ label: string, hint: string, types: readonly string[], multiple?: boolean, disabled?: boolean, invalid?: boolean, buttonId?: string, labelledBy?: string, describedBy?: string }>()
const emit = defineEmits<{ pick: [files: File[]] }>()

const id = useId()
const uploader = useTemplateRef<{ choose: () => void, clear: () => void }>('uploader')

function take({ files }: { files: File | File[] }): void {
  const picked = [files].flat()
  for (const file of picked as (File & { objectURL?: string })[]) {
    if (file.objectURL) {
      URL.revokeObjectURL(file.objectURL)
    }
  }
  uploader.value?.clear()
  emit('pick', picked)
}

const PT = {
  input: { class: 'filedrop__input', accept: props.types.join(','), tabindex: -1 },
  header: { hidden: true },
}
</script>

<template>
  <FileUpload ref="uploader" custom-upload auto :multiple="multiple" :disabled="disabled" :pt="PT" @uploader="take">
    <template #header><span /></template>
    <template #content>
      <button :id="buttonId" type="button" class="filedrop" :disabled="disabled" :aria-invalid="invalid || undefined" :aria-labelledby="labelledBy ? `${labelledBy} ${id}` : undefined" :aria-describedby="describedBy" @click="uploader?.choose()">
        <b :id="id">{{ label }}</b>
        <span class="fineprint">{{ hint }}</span>
      </button>
    </template>
  </FileUpload>
</template>

<style>
.filedrop__input {
  display: none;
}
.filedrop {
  display: grid;
  justify-items: center;
  gap: var(--space-2);
  width: 100%;
  padding: var(--space-5) var(--space-4);
  border: 1px dashed var(--color-border-control);
  border-radius: var(--radius-input);
  background: var(--color-shell);
  color: var(--color-ink);
  font: inherit;
  text-align: center;
  cursor: pointer;
}
.filedrop:hover {
  border-color: var(--color-ink);
}
.filedrop[aria-invalid='true'] {
  border-color: var(--color-danger);
}
.filedrop:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
