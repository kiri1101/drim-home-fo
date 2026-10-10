import type { AmenityCategory, DataEnvelope } from '#shared/types/api'

export default defineEventHandler(() => readFixture<DataEnvelope<AmenityCategory[]>>(fixtureKeys.amenities))
