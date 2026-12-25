<script setup lang="ts">
import type { OwnPropertyAnswer, PropertyForm } from '#shared/types/agent'

definePageMeta({ middleware: ['signed-in', 'agent'], key: 'bien' })

const NEW = 'nouveau'
const FURNISHED = [{ value: 'yes', label: 'Oui' }, { value: 'no', label: 'Non' }]
const BLANK = { title: '', type: '', area: '', bedrooms: '', bathrooms: '', toilets: '', size: '', furnished: 'no', description: '' }
const MAX_BEDROOMS = 50
const MAX_WASHROOMS = 20

const route = useRoute()
const { asAccount } = useAccount()
const { tree, propertyTypes, amenities } = await useReferenceData()
const said = useSaid()

const opened = String(route.params.id)
const listingId = isUuid(route.query.annonce) ? route.query.annonce : null
const id = ref<string | null>(opened === NEW ? null : opened)
const title = ref('')
const fields = reactive({ ...BLANK })
const chosen = ref<string[]>([])
const snapshot = () => JSON.stringify([fields, [...chosen.value].sort()])
const saved = ref(snapshot())
useLeaveGuard(() => snapshot() !== saved.value, { title: 'Quitter sans enregistrer ?', text: 'Vos dernières modifications seront perdues.', yes: 'Quitter', no: 'Rester' })

const areas = computed(() => neighbourhoods(tree.value).toSorted((a, b) => a.name.localeCompare(b.name, 'fr')))

function show({ data: property }: OwnPropertyAnswer): void {
  title.value = property.title
  Object.assign(fields, {
    title: property.title,
    type: property.property_type.id,
    area: property.location.id,
    bedrooms: String(property.bedrooms ?? ''),
    bathrooms: String(property.bathrooms ?? ''),
    toilets: String(property.toilets ?? ''),
    size: property.size === null ? '' : String(Number(property.size)).replace('.', ','),
    furnished: property.is_furnished ? 'yes' : 'no',
    description: property.description ?? '',
  })
  chosen.value = (property.amenities ?? []).map(amenity => amenity.id)
  saved.value = snapshot()
}

const { data, failure, reload } = useOwnData(async () => {
  if (id.value !== null) {
    show(await $fetch<OwnPropertyAnswer>(`/api/agent/properties/${id.value}`))
  }
  return true
})
const { blocked, errors, notice, submit } = useSubmission()

function toggle(amenity: string): void {
  chosen.value = chosen.value.includes(amenity) ? chosen.value.filter(known => known !== amenity) : [...chosen.value, amenity]
}

function body(): PropertyForm {
  const bedrooms = parseCount(fields.bedrooms, MAX_BEDROOMS)
  const bathrooms = parseCount(fields.bathrooms, MAX_WASHROOMS)
  const toilets = parseCount(fields.toilets, MAX_WASHROOMS)
  const size = parseArea(fields.size)
  const refused: Record<string, string> = {}
  const need = (field: string, wrong: boolean, message: string): void => {
    if (wrong) {
      refused[field] = message
    }
  }
  need('title', fields.title.trim() === '', 'Donnez un titre au bien.')
  need('property_type_id', fields.type === '', 'Choisissez un type de bien.')
  need('location_id', fields.area === '', 'Choisissez un quartier.')
  need('bedrooms', bedrooms === undefined, `Un nombre de 0 à ${MAX_BEDROOMS}.`)
  need('bathrooms', bathrooms === undefined, `Un nombre de 0 à ${MAX_WASHROOMS}.`)
  need('toilets', toilets === undefined, `Un nombre de 0 à ${MAX_WASHROOMS}.`)
  need('size', size === undefined, 'Une surface en m², par exemple 60 ou 60,5.')
  if (Object.keys(refused).length > 0) {
    throw refuseFields(refused)
  }
  return {
    title: fields.title.trim(),
    property_type_id: fields.type,
    location_id: fields.area,
    bedrooms: bedrooms ?? null,
    bathrooms: bathrooms ?? null,
    toilets: toilets ?? null,
    size: size ?? null,
    is_furnished: fields.furnished === 'yes',
    description: fields.description.trim() || null,
    amenity_ids: chosen.value,
  }
}

async function save(): Promise<void> {
  if (id.value !== null && snapshot() === saved.value) {
    return
  }
  const values = body()
  if (id.value === null) {
    const created = await asAccount($fetch<OwnPropertyAnswer>('/api/agent/properties', { method: 'POST', body: values }))
    id.value = created.data.id
  } else {
    await asAccount($fetch(`/api/agent/properties/${id.value}`, { method: 'PUT', body: values }))
  }
  title.value = values.title
  saved.value = snapshot()
}

function saveNew(): void {
  void submit(async () => {
    await save()
    await navigateTo({ path: `/agent/biens/${id.value}` }, { replace: true })
    said('Bien enregistré. Ajoutez maintenant les photos.')
  })
}

function next(): void {
  void submit(async () => {
    await save()
    await navigateTo(listingId === null ? { path: '/agent/annonces/nouvelle', query: { bien: id.value } } : `/agent/annonces/${listingId}`)
  })
}

function leave(): void {
  void submit(async () => {
    await save()
    await navigateTo('/agent')
    said('Bien enregistré. Vous le retrouverez dans « Nouvelle annonce ».')
  })
}

useSeoMeta({ title: () => `${title.value || 'Un nouveau bien'} · DrymHome` })
</script>

<template>
  <AgentShell current="listings" to-do="décrire un bien">
    <template #head>
      <div>
        <p class="eyebrow">Étape 1 sur 2 · Le bien</p>
        <h1>{{ title || 'Un nouveau bien' }}</h1>
      </div>
    </template>

    <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />
    <div v-else class="worksplit">
      <div>
        <AgentPhotos v-if="id" :property-id="id" />
        <section class="panel" aria-labelledby="description-titre">
          <h2 id="description-titre">Description</h2>
          <form id="bien" ref="form" novalidate @submit.prevent="id ? next() : saveNew()">
            <InputField v-model="fields.title" label="Titre" hint="Par exemple : Appartement 2 chambres à Makepe" :error="errors.title" maxlength="255" autocomplete="off" />
            <div class="fieldpair">
              <InputChoice v-model="fields.type" label="Type de bien" placeholder="Choisir" :options="propertyTypes" :error="errors.property_type_id" />
              <InputChoice v-model="fields.area" label="Quartier" placeholder="Choisir" :options="areas" filter :filter-fields="['name', 'aliases']" filter-placeholder="Chercher un quartier" empty-filter-message="Aucun quartier trouvé" auto-filter-focus :error="errors.location_id" />
            </div>
            <div class="fieldthree">
              <InputField v-model="fields.bedrooms" label="Chambres" inputmode="numeric" autocomplete="off" :error="errors.bedrooms" />
              <InputField v-model="fields.bathrooms" label="Salles de bain" inputmode="numeric" autocomplete="off" :error="errors.bathrooms" />
              <InputField v-model="fields.toilets" label="Toilettes" inputmode="numeric" autocomplete="off" :error="errors.toilets" />
            </div>
            <div class="fieldpair">
              <InputUnit v-model="fields.size" label="Surface" unit="m²" optional :error="errors.size" />
              <div class="field">
                <span class="field__label">Meublé</span>
                <SegmentedControl v-model="fields.furnished" legend="Meublé" :options="FURNISHED" block />
              </div>
            </div>
            <InputArea v-model="fields.description" label="Description" optional maxlength="5000" :error="errors.description" />
            <div v-if="amenities.length > 0" class="field" role="group" aria-labelledby="equipements">
              <span id="equipements" class="field__label">Équipements</span>
              <div class="chips">
                <template v-for="category in amenities" :key="category.id">
                  <BaseChip v-for="amenity in category.amenities" :key="amenity.id" toggle :active="chosen.includes(amenity.id)" @click="toggle(amenity.id)">{{ amenity.name }}</BaseChip>
                </template>
              </div>
            </div>
          </form>
        </section>
      </div>
      <aside>
        <section class="panel" aria-labelledby="ensuite-titre">
          <h2 id="ensuite-titre">Ensuite</h2>
          <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
          <template v-if="id">
            <p class="fineprint">Le prix et les conditions se règlent à l’étape suivante. Un même bien peut être à louer et à vendre.</p>
            <BaseButton type="submit" form="bien" variant="primary" block :disabled="blocked">Enregistrer et continuer</BaseButton>
            <BaseButton block :disabled="blocked" @click="leave">Enregistrer et quitter</BaseButton>
          </template>
          <template v-else>
            <p class="fineprint">Enregistrez la description, puis ajoutez les photos du bien.</p>
            <BaseButton type="submit" form="bien" variant="primary" block :disabled="blocked">Enregistrer et ajouter les photos</BaseButton>
          </template>
        </section>
      </aside>
    </div>
  </AgentShell>
</template>

<style scoped>
.fieldthree {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-3);
}
@media (max-width: 639.98px) {
  .fieldthree {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
