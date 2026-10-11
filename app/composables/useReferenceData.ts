import type { AmenityCategory, DataEnvelope, LocationNode, PropertyType } from '#shared/types/api'

/**
 * The location tree, property types and amenities, fetched once per page load
 * under fixed keys so every page and component shares one copy.
 */
export async function useReferenceData() {
  const [tree, types, amenities] = await Promise.all([
    useFetch<DataEnvelope<LocationNode[]>>('/api/locations/tree', { key: 'ref:tree' }),
    useFetch<DataEnvelope<PropertyType[]>>('/api/property-types', { key: 'ref:property-types' }),
    useFetch<DataEnvelope<AmenityCategory[]>>('/api/amenities', { key: 'ref:amenities' }),
  ])
  const treeData = computed(() => tree.data.value?.data ?? [])
  const propertyTypes = computed(() => types.data.value?.data ?? [])
  const amenityData = computed(() => amenities.data.value?.data ?? [])
  const names = computed(() => buildNameIndex(treeData.value, propertyTypes.value, amenityData.value))
  return { tree: treeData, propertyTypes, amenities: amenityData, names }
}
