import type { OwnProperty } from '#shared/types/agent'

export default defineEventHandler(event => laravel<{ data: OwnProperty[] }>(event, '/properties', { query: 'per_page=100', account: true }))
