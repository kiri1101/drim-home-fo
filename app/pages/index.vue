<script setup lang="ts">
import type { ListingPage, MarketType } from "#shared/types/api";
import InputSelect from "~/components/Input/InputSelect.vue";

/**
 * Text hero on bone paper — no photographic hero: a large image is the wrong
 * first request on paid mobile data, and the feed below is the real draw
 * (Phase A). The search form is a plain GET form, so its button works before
 * JavaScript arrives; with JavaScript it navigates without a reload. The
 * fields themselves all need JavaScript, so until then the button opens the
 * default search: rentals across Douala.
 */
useSeoMeta({
  title: "DrymHome — Trouvez un logement sans mauvaise surprise",
  description:
    "Location et vente à Douala. L’identité de chaque agent est vérifiée par une personne et chaque visite est enregistrée.",
});

const [{ data: latest }, reference] = await Promise.all([
  useFetch<ListingPage>("/api/listings", {
    key: "home:latest",
    query: toFetchQuery({ type: "rent", per_page: HOME_PER_PAGE }),
  }),
  useReferenceData(),
]);

const BUDGETS: Record<MarketType, number[]> = {
  rent: [50_000, 100_000, 150_000, 250_000],
  sale: [20_000_000, 50_000_000, 100_000_000],
};
const MARKETS = [
  { value: "rent", label: "Louer" },
  { value: "sale", label: "Acheter" },
];

const form = reactive({
  location_id: "",
  type: "rent" as MarketType,
  property_type_id: "",
  max_price: "",
});
watch(
  () => form.type,
  () => {
    form.max_price = "";
  },
);

const chips = computed(() => topNeighbourhoods(reference.tree.value, 6));
const hoods = computed(() => neighbourhoods(reference.tree.value));
const budgets = computed(() =>
  BUDGETS[form.type].map(amount => ({ id: String(amount), amount })),
);

async function search(): Promise<void> {
  await navigateTo({
    path: "/recherche",
    query: toRouteQuery(parseSearchQuery({ ...form })),
  });
}
</script>

<template>
  <div>
    <TopNav variant="home" />

    <main>
      <section class="hero wrap">
        <p class="eyebrow">Douala</p>

        <h1>Trouvez un logement sans mauvaise surprise</h1>

        <p class="lede">
          L’identité de chaque agent est vérifiée par une personne. Chaque
          visite est enregistrée. Les avis viennent uniquement de personnes qui
          ont visité.
        </p>

        <BaseCard
          as="form"
          class="searchbar"
          action="/recherche"
          method="get"
          role="search"
          @submit.prevent="search"
        >
          <LocationField v-model="form.location_id" :neighbourhoods="hoods" />

          <SegmentedControl
            v-model="form.type"
            legend="Louer ou acheter"
            :options="MARKETS"
          />

          <input-select
            v-model="form.property_type_id"
            :options="reference.propertyTypes.value"
            ariaLabel="Type de bien"
            placeholder="Tous les types"
          />

          <input-select
            v-model="form.max_price"
            :options="budgets"
            ariaLabel="Budget"
            placeholder="Tous budgets"
          >
            <template #option="{ option }">
              Jusqu’à {{ formatAmount(option.amount) }} FCFA
            </template>
          </input-select>

          <BaseButton variant="primary" type="submit">Rechercher</BaseButton>
        </BaseCard>

        <nav class="chips home-chips" aria-label="Quartiers populaires">
          <BaseChip
            v-for="hood in chips"
            :key="hood.id"
            :to="{
              path: '/recherche',
              query: toRouteQuery({ type: 'rent', location_id: hood.id }),
            }"
          >
            {{ hood.name }}
          </BaseChip>
        </nav>
      </section>

      <section class="wrap latest" aria-labelledby="latest-title">
        <h2 id="latest-title">Nouveautés cette semaine</h2>

        <div class="masonry">
          <ListingTile
            v-for="(listing, index) in latest?.data ?? []"
            :key="listing.id"
            :listing="listing"
            :eager="index < 2"
          />
        </div>

        <div class="grid justify-center mt-6">
          <BaseButton
            variant="primary"
            :to="{ path: '/recherche', query: { type: 'rent' } }"
          >
            Tout voir
          </BaseButton>
        </div>
      </section>

      <section class="triptych" aria-label="Ce que DrymHome vérifie">
        <div class="wrap triptych__grid">
          <div>
            <TrustBadge label="Vérifié" />

            <h3>Des agents dont l’identité est vérifiée</h3>

            <p>
              Une personne contrôle la pièce d’identité de chaque agent avant la
              mise en ligne de ses annonces.
            </p>
          </div>
          <div>
            <TrustBadge label="Enregistré" />

            <h3>Des visites enregistrées</h3>

            <p>
              Les deux parties confirment que la visite a eu lieu. Les absences
              comptent dans le score de confiance.
            </p>
          </div>
          <div>
            <TrustBadge label="Authentique" />

            <h3>Des avis après visite</h3>

            <p>
              Seule une personne ayant réellement visité peut laisser un avis
              sur l’agent.
            </p>
          </div>
        </div>
      </section>

      <section id="agents" class="wrap agents-band">
        <div>
          <p class="eyebrow">Pour les agents</p>

          <h2>Publiez vos biens gratuitement</h2>

          <p class="lede">
            Préparez vos annonces dès aujourd’hui. Elles passent en ligne une
            fois votre identité validée.
          </p>
        </div>

        <BaseButton variant="primary" to="/inscription?role=agent">
          Créer un compte agent
        </BaseButton>
      </section>
    </main>

    <footer class="footer wrap">
      <span class="wordmark">DrymHome</span>
      <span class="meta">Conditions · Confidentialité · Aide</span>
    </footer>
  </div>
</template>

<style scoped>
.hero {
  padding-block: var(--space-7) var(--space-6);
}
.hero h1 {
  font-size: var(--text-4xl);
  margin: var(--space-2) 0 0;
  max-width: 16ch;
}
.searchbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: var(--space-2);
  margin-top: var(--space-5);
}
.searchbar .input {
  flex: 1 1 40px;
}
.searchbar :deep(.topnav__search) {
  width: auto;
  flex: 0 0 auto;
}
.home-chips {
  margin-top: var(--space-4);
}
.latest .masonry {
  margin-top: var(--space-4);
}
.triptych {
  background: var(--color-surface);
  border-block: 1px solid var(--color-hairline);
  margin-top: var(--space-7);
  padding-block: var(--space-6);
}
.triptych__grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-5);
}
.triptych p {
  color: var(--color-muted);
  margin: 0;
}
.agents-band {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  padding-block: var(--space-7);
}
.footer {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  align-items: center;
  justify-content: space-between;
  padding-block: var(--space-5);
  border-top: 1px solid var(--color-hairline);
}
.wordmark {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--text-xl);
}
@media (max-width: 1023.98px) {
  .triptych__grid {
    grid-template-columns: 1fr;
    gap: var(--space-4);
  }
}
@media (max-width: 767.98px) {
  .hero h1 {
    font-size: var(--text-3xl);
  }
  .searchbar {
    flex-direction: column;
  }
  .searchbar > *,
  .searchbar :deep(.topnav__search) {
    width: 100%;
  }
}
@media (max-width: 639.98px) {
  .hero {
    padding-block: var(--space-5);
  }
  .hero h1 {
    font-size: var(--text-2xl);
  }
}
</style>
