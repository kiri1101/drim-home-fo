<script setup lang="ts">
import type { ListingResponse } from "#shared/types/api";

/**
 * The listing. The single primary action is "Demander une visite"; the visit
 * fee is stated as paid directly to the agent, and the trust block says what
 * the platform does and does not do — no money-custody language (Phase A).
 */
const route = useRoute();
const id = computed(() => String(route.params.id));
const { data, error } = await useFetch<ListingResponse>(
  () => `/api/listings/${id.value}`,
);

if (error.value !== undefined && error.value !== null) {
  const status = error.value.statusCode ?? 500;
  throw createError({
    statusCode: status,
    statusMessage:
      status === 404 ? "Annonce introuvable" : "Annonce indisponible",
    data: error.value.data,
    fatal: true,
  });
}

const reference = await useReferenceData();
const listing = computed(() => data.value!.data);
const property = computed(() => listing.value.property);
const { images, pending } = useArrivingPhotos(() => listing.value);
const price = computed(() =>
  formatPrice(
    listing.value.price,
    listing.value.type,
    listing.value.currency.symbol,
  ),
);
const visitFee = computed(() => {
  const fee = Number(listing.value.visit_fee ?? 0);
  return fee > 0
    ? `Frais de visite : ${formatAmount(fee)} ${listing.value.currency.symbol}, payés directement à l’agent.`
    : "Visite sans frais.";
});
const facts = computed(() =>
  [
    {
      value: property.value.bedrooms,
      label: property.value.bedrooms >= 2 ? "Chambres" : "Chambre",
    },
    {
      value: property.value.bathrooms,
      label: property.value.bathrooms >= 2 ? "Salles de bain" : "Salle de bain",
    },
    { value: property.value.toilets, label: "Toilettes" },
  ].filter(fact => fact.value > 0),
);
const area = computed(() => formatArea(property.value.size));
const paragraphs = computed(() =>
  (property.value.description ?? "").split(/\n+/).filter(Boolean),
);
const agent = computed(() => listing.value.user);
const signInHere = () =>
  withReturnPath("/connexion", `/annonce/${listing.value.id}`);
const visit = useMemberAction("visit", signInHere);
const message = useMemberAction("message", signInHere);
const photosOpen = ref(false);

const location = computed({
  get: () => property.value.location.id,
  set: (locationId: string) => {
    void navigateTo({
      path: "/recherche",
      query: toRouteQuery({
        type: listing.value.type,
        location_id: locationId === "" ? undefined : locationId,
      }),
    });
  },
});

useSeoMeta({
  title: () => `${property.value.title} · DrymHome`,
  description: () => (property.value.description ?? "").slice(0, 155),
});
</script>

<template>
  <div>
    <TopNav variant="search">
      <LocationField
        v-model="location"
        :neighbourhoods="neighbourhoods(reference.tree.value)"
      />
    </TopNav>

    <main class="wrap">
      <div :class="['gallery', { 'gallery--single': images.length < 3 }]">
        <PhotoFrame
          class="gallery__hero"
          :media="images[0]"
          ratio="auto"
          sizes="(min-width: 768px) 66vw, 100vw"
          eager
          :pending="pending > 0"
        />
        <PhotoFrame
          v-for="image in images.slice(1, 3)"
          :key="image.id"
          :media="image"
          ratio="auto"
          sizes="33vw"
        />
        <BaseButton
          v-if="images.length > 1"
          class="gallery__more"
          @click="photosOpen = true"
          >Voir les {{ images.length }} photos</BaseButton
        >
      </div>

      <div class="listing">
        <div class="listing__main">
          <h1>{{ property.title }}</h1>
          <p class="meta">
            {{ property.location.name }} ·
            {{ availabilityLabel(listing.available_from, new Date()) }}
          </p>

          <div class="facts">
            <BaseCard v-for="fact in facts" :key="fact.label" class="fact"
              ><b>{{ fact.value }}</b
              ><span class="meta">{{ fact.label }}</span></BaseCard
            >
            <BaseCard v-if="area" class="fact"
              ><b>{{ area }}</b
              ><span class="meta">Surface</span></BaseCard
            >
          </div>

          <template v-if="property.amenities?.length">
            <h2 class="section-title">Équipements</h2>
            <div class="chips">
              <BaseChip
                v-for="amenity in property.amenities"
                :key="amenity.id"
                as="span"
                >{{ amenity.name }}</BaseChip
              >
            </div>
          </template>

          <template v-if="paragraphs.length">
            <h2 class="section-title">Description</h2>
            <p
              v-for="(paragraph, index) in paragraphs"
              :key="index"
              class="lede"
            >
              {{ paragraph }}
            </p>
          </template>

          <BaseCard class="trustblock">
            <h3>Ce qu’il faut savoir</h3>
            <ul>
              <li>
                <TrustBadge label="Vérifié" /> L’identité de l’agent a été
                contrôlée par une personne.
              </li>
              <li>
                <TrustBadge label="Enregistré" /> La visite est enregistrée :
                vous et l’agent la confirmez.
              </li>
              <li>
                Les frais de visite sont <b>payés directement à l’agent</b>.
                DrymHome ne perçoit jamais cet argent.
              </li>
            </ul>
          </BaseCard>
        </div>

        <aside class="listing__side">
          <BaseCard class="booking">
            <b class="tile__price"
              >{{ price.amount }} <span class="meta">{{ price.unit }}</span></b
            >
            <p class="meta">{{ visitFee }}</p>
            <BaseButton
              class="booking__cta"
              variant="primary"
              block
              v-bind="visit"
              >Demander une visite</BaseButton
            >
            <BaseButton block v-bind="message">Message</BaseButton>
          </BaseCard>

          <BaseCard class="agentcard">
            <span class="avatar">
              <PhotoFrame
                v-if="agent.profile?.avatar"
                :media="agent.profile.avatar"
                ratio="1 / 1"
                sizes="48px"
                decorative
              />
              <span v-else aria-hidden="true">{{
                agent.first_name.charAt(0)
              }}</span>
            </span>
            <div>
              <b>{{ agentDisplayName(agent) }}</b>
              <div v-if="agent.profile?.agency_name" class="meta">
                {{ agent.profile.agency_name }}
              </div>
              <TrustScore :score="agent.trust?.score" />
              <!-- True by invariant — only vetted agents can publish — until the API states it (drim-home#191). -->
              <TrustBadge label="Identité vérifiée" />
            </div>
          </BaseCard>
        </aside>
      </div>
    </main>

    <div class="mobilebar">
      <div>
        <b class="tile__price">{{ price.amount }}</b>
        <span class="meta">{{ price.unit }}</span>
      </div>
      <BaseButton variant="primary" v-bind="visit"
        >Demander une visite</BaseButton
      >
    </div>

    <PhotoDialog
      :open="photosOpen"
      :images="images"
      :title="property.title"
      @close="photosOpen = false"
    />
  </div>
</template>

<style scoped>
.gallery {
  display: grid;
  grid-template-columns: 2fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: var(--space-1);
  position: relative;
  margin-top: var(--space-4);
  border-radius: var(--radius-card);
  overflow: hidden;
  height: min(56vw, 460px);
}
.gallery--single {
  grid-template-columns: 1fr;
  grid-template-rows: 1fr;
}
.gallery__hero {
  grid-row: 1/3;
}
.gallery--single .gallery__hero {
  grid-row: auto;
}
.gallery--single :deep(.photo__soon) {
  font-size: var(--text-base);
}
.gallery :deep(.photo) {
  height: 100%;
}
.gallery__more {
  position: absolute;
  right: var(--space-3);
  bottom: var(--space-3);
}
.listing {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: var(--space-6);
  padding-block: var(--space-5);
}
.listing h1 {
  font-size: var(--text-2xl);
}
.facts {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--space-2);
  margin-block: var(--space-4);
}
.fact {
  padding: var(--space-3);
  display: grid;
  gap: 2px;
}
.fact b {
  font-size: var(--text-lg);
}
.section-title {
  margin-top: var(--space-5);
  margin-bottom: var(--space-2);
}
.trustblock {
  padding: var(--space-4);
  margin-top: var(--space-5);
}
.trustblock ul {
  margin: var(--space-2) 0 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: var(--space-2);
  color: var(--color-muted);
}
.booking {
  padding: var(--space-4);
  display: grid;
  gap: var(--space-2);
  position: sticky;
  top: var(--space-4);
}
.booking p {
  margin: 0;
}
.tile__price {
  font-size: var(--text-lg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.agentcard {
  padding: var(--space-4);
  display: flex;
  gap: var(--space-3);
  align-items: center;
  margin-top: var(--space-3);
}
.avatar {
  width: 48px;
  height: 48px;
  flex: none;
  border-radius: 50%;
  overflow: hidden;
  background: #efe9e0;
  border: 1px solid var(--color-hairline);
  display: grid;
  place-items: center;
  font-weight: 600;
}
.mobilebar {
  display: none;
  position: sticky;
  bottom: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4)
    calc(var(--space-3) + env(safe-area-inset-bottom, 0px));
  background: var(--color-surface);
  border-top: 1px solid var(--color-hairline);
  box-shadow: var(--shadow-overlay);
}
@media (max-width: 1023.98px) {
  .listing {
    grid-template-columns: 1fr;
  }
  .booking {
    position: static;
  }
}
@media (max-width: 767.98px) {
  .gallery {
    grid-template-columns: 1fr;
    grid-template-rows: 1fr;
    height: 220px;
  }
  .gallery > :not(.gallery__hero):not(.gallery__more) {
    display: none;
  }
  .facts {
    grid-template-columns: repeat(2, 1fr);
  }
  .booking__cta {
    display: none;
  }
  .mobilebar {
    display: flex;
  }
}
</style>
