<script setup lang="ts">
import type { DataEnvelope, LocationNode } from '#shared/types/api'
import type { ProfileChanges, UserPayload } from '#shared/types/account'
import type NeighbourhoodPicker from '~/components/NeighbourhoodPicker.vue'

const props = defineProps<{ user: UserPayload, editable: boolean }>()

const { details, updateProfile } = useAccount()
const { blocked, errors, notice, submit } = useSubmission()

const isAgent = computed(() => props.user.publishing !== null)
const firstName = ref('')
const lastName = ref('')
const phone = ref('')
const agencyName = ref('')
const areas = ref<{ zones: string[], proposals: string[] }>({ zones: [], proposals: [] })
const picker = useTemplateRef<InstanceType<typeof NeighbourhoodPicker>>('picker')
const filledFrom = shallowRef(props.user)
const outcome = ref<'saved' | 'unchanged' | null>(null)

const zonesOf = (user: UserPayload): string[] => (user.zones ?? []).map(zone => zone.id)

function fill(user: UserPayload): void {
  filledFrom.value = user
  firstName.value = user.first_name
  lastName.value = user.last_name
  phone.value = user.phone ?? ''
  agencyName.value = user.profile?.agency_name ?? ''
  areas.value = { zones: zonesOf(user), proposals: [...user.zone_proposals ?? []] }
}
fill(props.user)

watch(() => props.user, (user) => {
  const typed = { firstName: firstName.value, lastName: lastName.value, phone: phone.value, agencyName: agencyName.value }
  const touched = changes()
  fill(user)
  if (touched.first_name !== undefined) {
    firstName.value = typed.firstName
  }
  if (touched.last_name !== undefined) {
    lastName.value = typed.lastName
  }
  if (touched.phone !== undefined) {
    phone.value = typed.phone
  }
  if (touched.agency_name !== undefined) {
    agencyName.value = typed.agencyName
  }
  areas.value = {
    zones: touched.zone_coverage ?? areas.value.zones,
    proposals: touched.zone_proposals ?? areas.value.proposals,
  }
})

const { data: tree, error: treeError } = useFetch<DataEnvelope<LocationNode[]>>('/api/locations/tree', { key: 'ref:tree', lazy: true, server: false, immediate: isAgent.value })
const places = computed(() => neighbourhoods(tree.value?.data ?? []))

const sameList = (a: string[], b: string[]): boolean => a.length === b.length && a.every(value => b.includes(value))

function changes(): ProfileChanges {
  const user = filledFrom.value
  const typedPhone = phone.value.trim() || null
  return {
    ...(firstName.value.trim() !== user.first_name && { first_name: firstName.value }),
    ...(lastName.value.trim() !== user.last_name && { last_name: lastName.value }),
    ...(typedPhone !== user.phone && { phone: typedPhone }),
    ...(isAgent.value && {
      ...(agencyName.value.trim() !== (user.profile?.agency_name ?? '') && { agency_name: agencyName.value }),
      ...(!sameList(areas.value.zones, zonesOf(user)) && { zone_coverage: areas.value.zones }),
      ...(!sameList(areas.value.proposals, user.zone_proposals ?? []) && { zone_proposals: areas.value.proposals }),
    }),
  }
}

function save(): void {
  void submit(async () => {
    outcome.value = null
    picker.value?.addProposal()
    await nextTick()
    const changed = changes()
    if (Object.keys(changed).length === 0) {
      outcome.value = 'unchanged'
      return
    }
    const before = details.value
    await updateProfile(changed)
    if (details.value && details.value !== before) {
      fill(details.value)
    }
    outcome.value = 'saved'
  })
}
</script>

<template>
  <section class="panel" aria-labelledby="profil">
    <h2 id="profil">Profil</h2>
    <GateMessage v-if="!editable" action="modifier votre profil" />
    <form ref="form" method="post" data-form="profile" @submit.prevent="save">
      <fieldset :disabled="!editable">
        <div class="fieldpair">
          <InputField v-model="firstName" label="Prénom" :error="errors.first_name" autocomplete="given-name" :required="user.first_name !== ''" />
          <InputField v-model="lastName" label="Nom" :error="errors.last_name" autocomplete="family-name" :required="user.last_name !== ''" />
        </div>
        <InputField v-model="phone" label="Téléphone" optional :error="errors.phone" type="tel" autocomplete="tel" maxlength="20" :placeholder="editable ? '+237 6XX XX XX XX' : 'Non renseigné'" />
        <template v-if="isAgent">
          <InputField v-model="agencyName" label="Nom de votre agence" :error="errors.agency_name" autocomplete="organization" required />
          <NeighbourhoodPicker ref="picker" v-model="areas" :neighbourhoods="places" :error="errors.zone_coverage ?? errors.zone_proposals" :unavailable="treeError !== undefined" />
        </template>
      </fieldset>
      <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
      <p v-if="outcome === 'saved'" class="notice" role="status"><span aria-hidden="true">✓</span> Vos modifications sont enregistrées.</p>
      <p v-else-if="outcome === 'unchanged'" class="notice" role="status">Aucune modification à enregistrer.</p>
      <BaseButton v-if="editable" variant="primary" type="submit" :disabled="blocked">Enregistrer</BaseButton>
    </form>
  </section>
</template>
