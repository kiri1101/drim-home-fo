<script setup lang="ts">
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
}>(), { media: null, src: undefined, sizes: undefined, ratio: undefined, eager: false, decorative: false })

const broken = ref(false)
watch(() => props.src, () => {
  broken.value = false
})
const sources = computed(() => imageSources(props.media))
const aspect = computed(() => props.ratio
  ?? (props.media?.width && props.media.height ? `${props.media.width} / ${props.media.height}` : '4 / 3'))
const alt = computed(() => props.decorative ? '' : (props.media?.alt_text ?? 'Photo de l’annonce'))
</script>

<template>
  <span class="photo" :style="{ aspectRatio: aspect }">
    <img v-if="src && !broken" :src="src" :alt="alt" loading="lazy" decoding="async" @error="broken = true">
    <picture v-else-if="sources">
      <source v-if="sources.webp" type="image/webp" :srcset="sources.webp" :sizes="sizes">
      <img
        :src="sources.src ?? undefined"
        :srcset="sources.fallback ?? undefined"
        :sizes="sizes"
        :width="media?.width ?? undefined"
        :height="media?.height ?? undefined"
        :alt="alt"
        :loading="eager ? 'eager' : 'lazy'"
        :fetchpriority="eager ? 'high' : 'auto'"
        decoding="async"
      >
    </picture>
    <slot />
  </span>
</template>

<style scoped>
.photo{position:relative;display:block;overflow:hidden;background:linear-gradient(135deg,#EFE9E0 0 45%,#EAE4DB 45% 55%,#EFE9E0 55% 100%)}
.photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
</style>
