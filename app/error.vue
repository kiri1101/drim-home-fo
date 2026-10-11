<script setup lang="ts">
import type { NuxtError } from '#app'

/**
 * French, calm, and always one link away from somewhere useful. A listing the
 * demo never captured is told apart from a page that does not exist: a map pin
 * can point at one, and "introuvable" would blame the link.
 */
const props = defineProps<{ error: NuxtError }>()

/**
 * The detail route marks an uncaptured listing with `data.reason`. The error
 * reaches this page with that marker nested one level down (the fetch error's
 * own body), and as an object or a JSON string depending on where it was raised.
 */
function reasonOf(data: unknown): string | undefined {
  const value: unknown = typeof data === 'string' ? safeParse(data) : data
  if (typeof value !== 'object' || value === null) {
    return undefined
  }
  const record = value as { reason?: unknown, data?: unknown }
  return typeof record.reason === 'string' ? record.reason : reasonOf(record.data)
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const notFound = computed(() => props.error.statusCode === 404)
const notCaptured = computed(() => notFound.value && reasonOf(props.error.data) === 'fixture-not-captured')
const eyebrow = computed(() => notCaptured.value ? 'Données de démonstration' : `Erreur ${props.error.statusCode}`)
const heading = computed(() => {
  if (notCaptured.value) {
    return 'Cette annonce n’est pas dans la démonstration'
  }
  return notFound.value ? 'Cette page est introuvable' : 'Une erreur est survenue'
})
const lede = computed(() => {
  if (notCaptured.value) {
    return 'La démonstration ne contient qu’une partie du catalogue : cette annonce n’a pas été capturée pour la Phase B.'
  }
  return notFound.value ? 'L’annonce a peut-être été retirée, ou le lien est incomplet.' : 'Réessayez dans un instant.'
})

useSeoMeta({ title: () => `${notCaptured.value ? 'Annonce hors démonstration' : (notFound.value ? 'Page introuvable' : 'Erreur')} · DrymHome` })
</script>

<template>
  <div>
    <TopNav variant="home" />
    <main class="wrap error">
      <p class="eyebrow">{{ eyebrow }}</p>
      <h1>{{ heading }}</h1>
      <p class="lede">{{ lede }}</p>
      <BaseButton v-if="notCaptured" variant="primary" @click="clearError({ redirect: '/recherche' })">Voir toutes les annonces</BaseButton>
      <BaseButton v-else variant="primary" @click="clearError({ redirect: '/' })">Retour à l’accueil</BaseButton>
    </main>
  </div>
</template>

<style scoped>
.error{display:grid;gap:var(--space-3);justify-items:start;padding-block:var(--space-8)}
.error h1{font-size:var(--text-3xl)}
</style>
