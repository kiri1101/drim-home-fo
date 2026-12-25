<script setup lang="ts">
import Checkbox from 'primevue/checkbox'
import type { OwnListing, OwnListingPage } from '#shared/types/agent'

definePageMeta({ middleware: ['signed-in', 'agent'] })
useSeoMeta({ title: 'Choisir ce qui revient en ligne · DrymHome' })

interface Result { id: string, title: string, refused: string | null }

const { account, asAccount } = useAccount()
const identityState = useIdentityState()
const { data, failure, refresh, reload } = useOwnData(async () => {
  const [page, state] = await Promise.all([$fetch<OwnListingPage>('/api/agent/listings', { query: { status: 'draft', per_page: 100 } }), identityState()])
  return { ...page, identity: state }
})
const picked = ref<string[]>([])
const results = ref<Result[]>([])
const sending = ref(false)

const drafts = computed(() => data.value?.data ?? [])
const limit = computed(() => data.value?.meta.active_limit ?? null)
const free = computed(() => slotsLeft(data.value?.meta.counts.active ?? 0, limit.value))
const identity = computed(() => account.value?.publishing && account.value.publishing !== 'enabled' ? identityCheck(account.value.publishing, data.value?.identity ?? null) : null)
const goodPhotos = (listing: OwnListing) => photosCheck(listing.photos).state === 'ok'
const locked = (listing: OwnListing) => sending.value || !goodPhotos(listing) || (!picked.value.includes(listing.id) && picked.value.length >= free.value)
const chosenLabel = computed(() => Number.isFinite(free.value) ? `${picked.value.length} sur ${free.value} ${plural(picked.value.length, 'choisie', 'choisies')}` : formatCount(picked.value.length, 'choisie', 'choisies'))

async function publishPicked(): Promise<void> {
  sending.value = true
  results.value = []
  for (const listing of drafts.value.filter(draft => picked.value.includes(draft.id))) {
    let refused: string | null = null
    try {
      await asAccount($fetch(`/api/agent/listings/${listing.id}/publish`, { method: 'POST', body: {} }))
    } catch (error) {
      refused = formFailure(error).message
    }
    results.value.push({ id: listing.id, title: listing.property.title, refused })
    if (account.value === null) {
      return
    }
  }
  picked.value = []
  await refresh()
  sending.value = false
}

const PT = { root: { class: 'pick' }, input: { class: 'pick__input' }, box: { class: 'pick__box' }, icon: { class: 'pick__icon' } }
</script>

<template>
  <AgentShell current="listings" to-do="publier vos annonces" narrow>
    <template #head>
      <div>
        <h1>Choisissez ce qui revient en ligne</h1>
        <p class="lede">Vos brouillons sont tous ici. Rien n’est supprimé.<template v-if="limit !== null"> Votre formule permet {{ formatCount(limit, 'annonce', 'annonces') }} en ligne.</template></p>
      </div>
    </template>

    <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />
    <template v-else>
      <section v-if="results.length > 0" class="panel" role="status" aria-label="Résultat par annonce">
        <ul class="checks">
          <li v-for="result in results" :key="result.id" :class="result.refused ? 'checks__missing' : 'checks__ok'">
            <span aria-hidden="true">{{ result.refused ? '✕' : '✓' }}</span>
            <span>{{ result.title }}<small>{{ result.refused ?? 'En ligne' }}</small></span>
          </li>
        </ul>
        <div><BaseButton to="/agent/annonces">Voir mes annonces en ligne</BaseButton></div>
      </section>

      <section v-if="identity" class="panel" aria-label="Avant de publier">
        <AgentChecks :checks="[identity]" />
        <div v-if="identity.state === 'missing' && account?.publishing === 'awaiting_identity'"><BaseButton variant="primary" to="/identite">Vérifier mon identité</BaseButton></div>
      </section>
      <p v-else-if="drafts.length === 0">Aucun brouillon à publier.</p>
      <template v-else-if="free === 0">
        <p class="notice">{{ quotaCheck(data.meta.counts.active, limit).text }}. Archivez-en une pour en publier une autre.</p>
        <div><BaseButton to="/agent/annonces">Voir mes annonces en ligne</BaseButton></div>
      </template>
      <template v-else>
        <div class="rows">
          <b aria-live="polite">{{ chosenLabel }}</b>
          <AgentPlaces v-if="Number.isFinite(free)" :used="picked.length" :limit="free" :label="chosenLabel" />
        </div>
        <ul class="rows">
          <li v-for="listing in drafts" :key="listing.id">
            <component :is="goodPhotos(listing) ? 'label' : 'div'" :class="['pickrow', { 'pickrow--off': locked(listing) }]">
              <AgentListingRow :listing="listing">
                <template #before>
                  <Checkbox v-model="picked" :value="listing.id" :disabled="locked(listing)" :aria-label="listing.property.title" :pt="PT" />
                </template>
                <template v-if="!goodPhotos(listing)" #default><BaseButton :to="{ path: `/agent/biens/${listing.property.id}`, query: { annonce: listing.id } }" :aria-label="`Voir les photos, ${listing.property.title}`">Voir les photos</BaseButton></template>
              </AgentListingRow>
            </component>
          </li>
        </ul>
        <div><BaseButton variant="primary" :disabled="sending || picked.length === 0" @click="publishPicked">{{ sending ? 'Publication…' : picked.length > 1 ? `Publier ces ${picked.length} annonces` : 'Publier cette annonce' }}</BaseButton></div>
      </template>
    </template>
  </AgentShell>
</template>

<style>
.pickrow {
  display: block;
}
label.pickrow {
  cursor: pointer;
}
label.pickrow--off {
  cursor: default;
}
.pickrow .lrow {
  grid-template-columns: 24px 96px minmax(0, 1fr) auto;
}
.pick {
  position: relative;
  display: grid;
  width: 22px;
  height: 22px;
}
.pick__input {
  position: absolute;
  inset: -11px;
  z-index: 1;
  width: 44px;
  height: 44px;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}
.pick__box {
  display: grid;
  place-items: center;
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-chip);
  background: var(--color-surface);
  color: var(--color-surface);
}
.pick[data-p-checked='true'] .pick__box {
  border-color: var(--color-ink);
  background: var(--color-ink);
}
.pick[data-p-disabled='true'] .pick__box {
  border-style: dashed;
}
.pick__input:focus-visible + .pick__box {
  outline: 2px solid var(--color-action);
  outline-offset: 2px;
}
.pick__icon {
  width: 12px;
  height: 12px;
}
@media (max-width: 767.98px) {
  .pickrow .lrow {
    grid-template-columns: 24px 72px minmax(0, 1fr);
  }
}
</style>
