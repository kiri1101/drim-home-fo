import type { DataEnvelope, PropertyType } from '#shared/types/api'

export default defineEventHandler(() => readFixture<DataEnvelope<PropertyType[]>>(fixtureKeys.propertyTypes))
