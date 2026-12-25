<script setup lang="ts">
import Skeleton from 'primevue/skeleton'
import type { Media } from '#shared/types/api'

/**
 * Photos reserve their ratio so nothing reflows as they arrive — the worst
 * failure of a photo feed on a slow connection (Phase A). With nothing
 * servable it stays the paper placeholder; it never renders a broken image.
 */
const props = withDefaults(defineProps<{
  media?: Media | null
  src?: string
  sizes?: string
  ratio?: string
  eager?: boolean
  decorative?: boolean
  pending?: boolean
}>(), { media: null, src: undefined, sizes: undefined, ratio: undefined, eager: false, decorative: false, pending: false })

const image = useTemplateRef<HTMLImageElement>('image')
const broken = ref(false)
const state = ref<'loading' | 'shown' | 'failed'>('loading')
const fading = ref(false)
watch(() => props.src, () => {
  broken.value = false
})
const sources = computed(() => imageSources(props.media))
const preview = computed(() => broken.value ? undefined : props.src)
const address = computed(() => preview.value ?? sources.value?.src ?? null)
const waiting = computed(() => address.value === null ? props.pending : state.value === 'loading')

function failed(): void {
  if (preview.value === undefined) {
    state.value = 'failed'
  } else {
    broken.value = true
  }
}

function shown(): void {
  state.value = 'shown'
  fading.value = false
}

function look(): void {
  if (!image.value?.complete) {
    fading.value = !props.eager
  } else if (image.value.naturalWidth > 0) {
    shown()
  } else {
    failed()
  }
}

onMounted(look)
watch(address, () => {
  state.value = 'loading'
  void nextTick(look)
})
const aspect = computed(() => props.ratio
  ?? (props.media?.width && props.media.height ? `${props.media.width} / ${props.media.height}` : '4 / 3'))
const alt = computed(() => props.decorative ? '' : (props.media?.alt_text ?? 'Photo de l’annonce'))
</script>

<template>
  <span class="photo" :style="{ aspectRatio: aspect }">
    <Skeleton v-if="waiting" unstyled height="100%" :pt="{ root: { class: 'photo__skeleton' } }" />
    <span v-if="pending && address === null && !decorative" class="photo__soon">
      <i class="pi pi-image" aria-hidden="true" />
      Photos bientôt disponibles
    </span>
    <img v-if="preview" ref="image" :class="{ 'photo__img--waiting': fading }" :src="preview" :alt="alt" loading="lazy" decoding="async" @load="shown" @error="failed">
    <picture v-else-if="sources && state !== 'failed'">
      <source v-if="sources.webp" type="image/webp" :srcset="sources.webp" :sizes="sizes">
      <img
        ref="image"
        :class="{ 'photo__img--waiting': fading }"
        :src="sources.src ?? undefined"
        :srcset="sources.fallback ?? undefined"
        :sizes="sizes"
        :width="media?.width ?? undefined"
        :height="media?.height ?? undefined"
        :alt="alt"
        :loading="eager ? 'eager' : 'lazy'"
        :fetchpriority="eager ? 'high' : 'auto'"
        decoding="async"
        @load="shown"
        @error="failed"
      >
    </picture>
    <slot />
  </span>
</template>

<style scoped>
.photo{position:relative;display:block;overflow:hidden;background:linear-gradient(135deg,#EFE9E0 0 45%,#EAE4DB 45% 55%,#EFE9E0 55% 100%)}
.photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:opacity .2s ease-out}
.photo img.photo__img--waiting{opacity:0}
.photo :deep(.photo__skeleton){position:absolute;inset:0;overflow:hidden;background:#EFE9E0}
.photo :deep(.photo__skeleton)::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 32%,var(--color-shell) 50%,transparent 68%);animation:photo-shine 1.6s ease-in-out infinite}
.photo__soon{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:var(--space-2);padding:0 var(--space-4);text-align:center;font-size:var(--text-xs)}
.photo__soon .pi{font-size:var(--text-xl);color:var(--color-muted)}
@keyframes photo-shine{from{transform:translateX(-70%)}to{transform:translateX(70%)}}
</style>
