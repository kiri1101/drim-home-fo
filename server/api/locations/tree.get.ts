import type { DataEnvelope, LocationNode } from '#shared/types/api'

export default defineEventHandler(() => readFixture<DataEnvelope<LocationNode[]>>(fixtureKeys.tree))
