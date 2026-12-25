<script setup lang="ts">
import type { OwnListing } from '#shared/types/agent'
import type { Places } from '~/composables/useListingActions'

const props = defineProps<{ listing: OwnListing, places: Places, disabled: boolean, actions: ReturnType<typeof useListingActions> }>()

const { account } = useAccount()
const editPath = computed(() => `/agent/annonces/${props.listing.id}`)
const named = (action: string) => `${action}, ${props.listing.property.title}`
const ready = computed(() => account.value?.publishing === 'enabled'
  && readyToPublish([photosCheck(props.listing.photos), quotaCheck(props.places.active, props.places.limit)]))
</script>

<template>
  <template v-if="listing.status === 'active'">
    <BaseButton :to="`/annonce/${listing.id}`" :aria-label="named('Voir')">Voir</BaseButton>
    <BaseButton :disabled="disabled" :aria-label="named(listing.type === 'rent' ? 'Marquer louée' : 'Marquer vendue')" @click="actions.conclude(listing)">{{ listing.type === 'rent' ? 'Marquer louée' : 'Marquer vendue' }}</BaseButton>
    <BaseButton :disabled="disabled" :aria-label="named('Archiver')" @click="actions.archive(listing, places)">Archiver</BaseButton>
  </template>
  <template v-else-if="listing.status === 'draft'">
    <BaseButton v-if="ready" variant="primary" :disabled="disabled" :aria-label="named('Publier')" @click="actions.publish(listing)">Publier</BaseButton>
    <BaseButton :variant="ready ? 'default' : 'primary'" :to="editPath" :aria-label="named(ready ? 'Modifier' : 'Continuer')">{{ ready ? 'Modifier' : 'Continuer' }}</BaseButton>
    <BaseButton :disabled="disabled" :aria-label="named('Supprimer')" @click="actions.remove(listing)">Supprimer</BaseButton>
  </template>
  <template v-else>
    <BaseButton :to="editPath" :aria-label="named('Republier')">Republier</BaseButton>
    <BaseButton v-if="listing.status === 'archived'" :disabled="disabled" :aria-label="named('Supprimer')" @click="actions.remove(listing)">Supprimer</BaseButton>
  </template>
</template>
