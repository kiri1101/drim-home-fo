<script setup lang="ts">
import { NuxtLink } from "#components";
import type { Listing } from "#shared/types/api";

/**
 * The feed tile. Its shape follows the photo count (decision D5). The save
 * control sits beside the link, not inside it: an interactive element inside
 * a link is invalid and unreachable by keyboard.
 */
const props = withDefaults(
  defineProps<{ listing: Listing; eager?: boolean }>(),
  { eager: false },
);

const hovered = useHoveredListing();
const { images: arrived, pending } = useArrivingPhotos(() => props.listing);
const images = computed(() => arrived.value.slice(0, 3));
const photoCount = computed(
  () =>
    Math.max(props.listing.property.media_count ?? 0, arrived.value.length)
    + pending.value,
);
const variant = computed(() => tileVariant(photoCount.value));
const price = computed(() =>
  formatPrice(
    props.listing.price,
    props.listing.type,
    props.listing.currency.symbol,
  ),
);
const summary = computed(() => listingSummary(props.listing));
const save = useMemberAction("save", () =>
  withReturnPath("/connexion", `/annonce/${props.listing.id}`),
);
const remaining = computed(() =>
  Math.max(0, photoCount.value - images.value.length),
);
const sizes = "(min-width: 1280px) 300px, (min-width: 640px) 33vw, 50vw";

function enter(): void {
  hovered.value = props.listing.id;
}

function leave(): void {
  if (hovered.value === props.listing.id) {
    hovered.value = null;
  }
}
</script>

<template>
  <article class="tile-wrap" @mouseenter="enter" @mouseleave="leave">
    <NuxtLink
      :to="`/annonce/${listing.id}`"
      :class="['tile', `tile--${variant}`]"
      @focus="enter"
      @blur="leave"
    >
      <PhotoFrame
        :media="images[0]"
        :ratio="variant === 'standard' ? '4 / 3' : '3 / 4'"
        :sizes="sizes"
        :eager="eager"
        :pending="pending > 0"
      >
        <span v-if="photoCount > 1 && images.length > 0" class="photo__count">
          {{ photoCountLabel(photoCount) }}
        </span>
      </PhotoFrame>

      <span v-if="variant === 'strip'" class="strip" aria-hidden="true">
        <PhotoFrame :media="images[1]" :pending="pending > 0" ratio="1 / 1" sizes="120px" decorative />
        <PhotoFrame :media="images[2]" :pending="pending > 0" ratio="1 / 1" sizes="120px" decorative />
        <span class="strip__more">+{{ remaining }}</span>
      </span>

      <span class="tile__body">
        <b class="tile__price">
          {{ price.amount }}
          <span class="meta text-xs sm:text-sm">{{ price.unit }}</span>
        </b>
        <span class="meta">{{ summary }}</span>

        <TrustScore :score="listing.user.trust?.score" />
      </span>
    </NuxtLink>

    <component
      :is="save.to ? NuxtLink : 'button'"
      class="tile__save"
      v-bind="save"
      :type="save.to ? undefined : 'button'"
      aria-label="Enregistrer cette annonce"
    >
      <i class="pi pi-heart" />
    </component>
  </article>
</template>

<style scoped>
.tile-wrap {
  position: relative;
  break-inside: avoid;
  margin-bottom: var(--space-3);
}
.tile {
  display: block;
  color: inherit;
  text-decoration: none;
  background: var(--color-surface);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-card);
  overflow: hidden;
}
.tile__body {
  display: grid;
  gap: var(--space-1);
  justify-items: start;
  padding: var(--space-2);
}
.tile__price {
  font-size: var(--text-lg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}
.tile__price .meta {
  font-weight: 400;
}
.photo__count {
  position: absolute;
  right: var(--space-2);
  bottom: var(--space-2);
  padding: 2px var(--space-2);
  border-radius: var(--radius-chip);
  background: color-mix(in srgb, var(--color-ink) 78%, transparent);
  color: var(--color-surface);
  font-size: var(--text-xs);
}
.strip {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  margin-top: 2px;
}
.strip__more {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  background: #efe9e0;
  color: var(--color-ink);
  font-size: var(--text-sm);
  font-weight: 600;
}
.tile__save {
  position: absolute;
  right: var(--space-2);
  top: var(--space-2);
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  padding: 0;
  background: var(--color-surface);
  border: 1px solid var(--color-hairline);
  color: var(--color-ink);
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}
@media (max-width: 639.98px) {
  .tile-wrap {
    margin-bottom: var(--space-2);
  }
}
</style>
