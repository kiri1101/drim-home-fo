<script setup lang="ts">
import Dialog from 'primevue/dialog'
import type { Media } from '#shared/types/api'

/**
 * Every photo of a listing, stacked, in PrimeVue's Dialog — unstyled and
 * headless, like the filter sheet. Focus lands on the close button and goes
 * back to "Voir les … photos" when the viewer closes.
 */
const props = defineProps<{ open: boolean, images: Media[], title: string }>()
const emit = defineEmits<{ close: [] }>()
const head = ref<HTMLElement | null>(null)

const visible = computed({
  get: () => props.open,
  set: (value: boolean) => {
    if (!value) {
      emit('close')
    }
  },
})

/** Deferred one tick so PrimeVue records the opener first (see FilterSheet.vue). */
function onShow(): void {
  void nextTick(() => head.value?.querySelector<HTMLElement>('button')?.focus())
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    dismissable-mask
    block-scroll
    :draggable="false"
    :aria-label="`Photos — ${title}`"
    :pt="{ mask: { class: 'photodialog-mask' }, root: { class: 'photodialog' } }"
    @show="onShow"
  >
    <template #container="{ closeCallback }">
      <div ref="head" class="photodialog__head">
        <b>{{ images.length }} photos</b>
        <BaseButton variant="ghost" aria-label="Fermer les photos" @click="closeCallback">✕</BaseButton>
      </div>
      <div class="photodialog__list">
        <PhotoFrame v-for="image in images" :key="image.id" :media="image" sizes="(min-width: 960px) 928px, 100vw" />
      </div>
    </template>
  </Dialog>
</template>

<style>
/* Not scoped: PrimeVue renders the mask and the panel itself, teleported to <body>. */
.photodialog-mask{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:var(--space-4);background:color-mix(in srgb,var(--color-ink) 70%,transparent)}
.photodialog{display:flex;flex-direction:column;width:min(960px,100%);max-height:92vh;border-radius:var(--radius-card);background:var(--color-surface);color:var(--color-ink);box-shadow:var(--shadow-overlay);overflow:hidden}
</style>

<style scoped>
.photodialog__head{display:flex;justify-content:space-between;align-items:center;padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-hairline)}
.photodialog__list{display:grid;gap:var(--space-2);min-height:0;overflow:auto;padding:var(--space-4)}
</style>
