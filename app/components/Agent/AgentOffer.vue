<script setup lang="ts">
import type { MarketType } from '#shared/types/api'
import type { IdentityCheck, ListingForm, OwnListing, OwnListingAnswer, OwnListingPage, OwnPhotos, OwnProperty, OwnPropertyAnswer, PhotoSummary } from '#shared/types/agent'

const props = defineProps<{ openedListing: string | null, openedProperty: string | null }>()

const MARKETS = [{ value: 'rent', label: 'À louer' }, { value: 'sale', label: 'À vendre' }]
const now = new Date()

const { account, asAccount, refresh: refreshAccount } = useAccount()
const identityState = useIdentityState()
const said = useSaid()

const id = ref(props.openedListing)
const listing = shallowRef<OwnListing | null>(null)
const property = shallowRef<OwnProperty | null>(null)
const fields = reactive({ type: 'rent', price: '', visitFee: '', from: '' })
const snapshot = () => JSON.stringify(fields)
const saved = ref(snapshot())
useLeaveGuard(() => snapshot() !== saved.value, { title: 'Quitter sans enregistrer ?', text: 'Vos dernières modifications seront perdues.', yes: 'Quitter', no: 'Rester' })

interface Facts { photos: PhotoSummary, active: number, limit: number | null, identity: IdentityCheck['status'] | null }

async function subject(): Promise<PhotoSummary> {
  if (id.value === null) {
    const path = `/api/agent/properties/${props.openedProperty}`
    const [answer, photos] = await Promise.all([$fetch<OwnPropertyAnswer>(path), $fetch<OwnPhotos>(`${path}/photos`)])
    property.value = answer.data
    return photos.meta
  }
  const { data: found } = await $fetch<OwnListingAnswer>(`/api/agent/listings/${id.value}`)
  const untouched = listing.value === null || snapshot() === saved.value
  listing.value = found
  property.value = found.property
  if (untouched) {
    Object.assign(fields, { type: found.type, price: formatAmount(found.price), visitFee: formatAmount(found.visit_fee ?? 0), from: futureDay(found.available_from, now) })
    saved.value = snapshot()
  }
  return found.photos
}

const { data, failure, refresh, reload } = useOwnData(async (): Promise<Facts> => {
  if (id.value === null && props.openedProperty === null) {
    throw createError({ statusCode: 404 })
  }
  const [photos, page, identity] = await Promise.all([
    subject(),
    $fetch<OwnListingPage>('/api/agent/listings', { query: { per_page: 1 } }),
    identityState(),
  ])
  return { photos, active: page.meta.counts.active, limit: page.meta.active_limit, identity }
})
const { blocked, errors, notice, submit } = useSubmission()
const actions = useListingActions(submit, refresh)

const live = computed(() => listing.value?.status === 'active')
const checks = computed(() => data.value === null || !account.value?.publishing ? [] : publishChecks({ publishing: account.value.publishing, ...data.value }))
const ready = computed(() => checks.value.length > 0 && readyToPublish(checks.value))
const missing = computed(() => checks.value.find(check => check.state === 'missing')?.about ?? null)
const propertyPath = computed(() => ({ path: `/agent/biens/${property.value?.id}`, query: id.value === null ? {} : { annonce: id.value } }))
const rooms = computed(() => [
  property.value?.bedrooms ? formatCount(property.value.bedrooms, 'chambre', 'chambres') : null,
  formatArea(property.value?.size ?? null),
  data.value ? photoCountLabel(data.value.photos.current) : null,
].filter(Boolean).join(' · '))
const cover = computed(() => {
  const photos = (property.value?.media ?? []).filter(media => media.type === 'image')
  return photos.find(photo => photo.is_primary) ?? photos[0]
})

usePhotoPolling(data, () => data.value?.photos.processing ?? 0, refresh)

function body(): ListingForm {
  const price = parseAmount(fields.price)
  const visitFee = parseAmount(fields.visitFee)
  const refused: Record<string, string> = {}
  if (price === null || price === 0) {
    refused.price = 'Indiquez un montant en FCFA, en chiffres.'
  }
  if (visitFee === null) {
    refused.visit_fee = 'Indiquez un montant en FCFA, ou 0 si la visite est gratuite.'
  }
  if (price === null || price === 0 || visitFee === null) {
    throw refuseFields(refused)
  }
  return { type: fields.type as MarketType, price, visit_fee: visitFee, available_from: fields.from || null }
}

async function save(): Promise<void> {
  const values = body()
  if (id.value !== null && snapshot() === saved.value) {
    return
  }
  if (id.value === null) {
    const created = await asAccount($fetch<{ id: string }>('/api/agent/listings', { method: 'POST', body: { ...values, property_id: props.openedProperty } }))
    id.value = created.id
    saved.value = snapshot()
    await navigateTo(`/agent/annonces/${created.id}`, { replace: true })
  } else {
    await asAccount($fetch(`/api/agent/listings/${id.value}`, { method: 'PUT', body: values }))
    saved.value = snapshot()
  }
}

function saveDraft(): void {
  void submit(async () => {
    await save()
    await refresh()
    said(listing.value?.status === 'draft' ? 'Brouillon enregistré.' : 'Modifications enregistrées.')
  })
}

function publish(): void {
  void submit(async () => {
    await save()
    try {
      await asAccount($fetch(`/api/agent/listings/${id.value}/publish`, { method: 'POST', body: {} }))
    } catch (error) {
      await Promise.all([refresh(), refreshAccount()])
      throw error
    }
    await navigateTo('/agent/annonces')
    said('Votre annonce est en ligne.')
  })
}

useSeoMeta({ title: () => `${property.value?.title ?? 'Votre annonce'} · DrymHome` })
</script>

<template>
  <AgentShell current="listings" to-do="préparer une annonce">
    <template #head>
      <div>
        <p class="eyebrow">{{ live ? 'Annonce en ligne' : 'Étape 2 sur 2 · L’offre' }}</p>
        <h1>{{ property?.title ?? 'Votre annonce' }}</h1>
      </div>
    </template>

    <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />
    <div v-else class="worksplit">
      <div>
        <section v-if="live && listing" class="panel" aria-label="Annonce en ligne">
          <p class="notice"><span><b>Cette annonce est en ligne.</b> Archivez-la pour la modifier, puis publiez-la de nouveau.</span></p>
          <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
          <div class="actions">
            <BaseButton :disabled="blocked" @click="actions.archive(listing, data)">Archiver l’annonce</BaseButton>
            <BaseButton :to="`/annonce/${listing.id}`">Voir l’annonce</BaseButton>
          </div>
        </section>
        <section v-else class="panel" aria-label="L’offre">
          <form ref="form" novalidate @submit.prevent="saveDraft">
            <div class="field">
              <span class="field__label">Vous proposez ce bien</span>
              <SegmentedControl v-model="fields.type" legend="Vous proposez ce bien" :options="MARKETS" block />
            </div>
            <InputUnit v-model="fields.price" :label="fields.type === 'rent' ? 'Loyer par mois' : 'Prix de vente'" unit="FCFA" :error="errors.price" />
            <InputUnit v-model="fields.visitFee" label="Frais de visite" unit="FCFA" hint="Le visiteur vous les paie directement. DrymHome n’encaisse rien. Mettez 0 si la visite est gratuite." :error="errors.visit_fee" />
            <InputField v-model="fields.from" type="date" :min="today(now)" label="Disponible à partir du" optional hint="Laissez vide si le bien est libre dès maintenant." :error="errors.available_from" />
            <BaseButton type="submit" :disabled="blocked">{{ listing === null || listing.status === 'draft' ? 'Enregistrer le brouillon' : 'Enregistrer' }}</BaseButton>
          </form>
        </section>

        <section class="panel" aria-labelledby="bien-titre">
          <div class="workhead">
            <h2 id="bien-titre">Le bien</h2>
            <NuxtLink v-if="!live" class="link link--target" :to="propertyPath">Modifier le bien</NuxtLink>
          </div>
          <div v-if="property" class="offer__property">
            <PhotoFrame :src="cover ? `/api/agent/photos/${cover.id}/preview` : undefined" ratio="4 / 3" decorative />
            <div>
              <b>{{ property.property_type.name }} · {{ property.location.name }}</b>
              <p class="fineprint">{{ rooms }}</p>
            </div>
          </div>
        </section>
      </div>

      <aside v-if="!live">
        <section class="panel" aria-labelledby="publier-titre">
          <h2 id="publier-titre">Avant de publier</h2>
          <AgentChecks :checks="checks" />
          <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
          <BaseButton v-if="missing === 'identity' && account?.publishing === 'awaiting_identity'" variant="primary" block to="/identite">Vérifier mon identité</BaseButton>
          <BaseButton v-else-if="missing === 'photos'" variant="primary" block :to="propertyPath">{{ data.photos.to_fix > 0 ? 'Corriger les photos' : 'Ajouter des photos' }}</BaseButton>
          <BaseButton v-else-if="missing === 'quota'" variant="primary" block to="/agent/annonces">Voir mes annonces en ligne</BaseButton>
          <BaseButton v-else variant="primary" block :disabled="blocked || !ready" @click="publish">Publier l’annonce</BaseButton>
          <p class="fineprint">Une annonce en ligne ne se modifie pas. Pour la changer, vous devrez l’archiver.</p>
        </section>
      </aside>
    </div>
  </AgentShell>
</template>

<style scoped>
.offer__property {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: var(--space-4);
  align-items: center;
}
.offer__property :deep(.photo) {
  border-radius: var(--radius-input);
}
</style>
