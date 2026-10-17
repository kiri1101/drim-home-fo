<script setup lang="ts">
import type { NuxtError } from '#app'

/** French, calm, and always one link away from somewhere useful. */
const props = defineProps<{ error: NuxtError }>()

const notFound = computed(() => props.error.statusCode === 404)
const eyebrow = computed(() => `Erreur ${props.error.statusCode}`)
const heading = computed(() => notFound.value ? 'Cette page est introuvable' : 'Une erreur est survenue')
const lede = computed(() => notFound.value ? 'L’annonce a peut-être été retirée, ou le lien est incomplet.' : 'Réessayez dans un instant.')

useSeoMeta({ title: () => `${notFound.value ? 'Page introuvable' : 'Erreur'} · DrymHome` })
</script>

<template>
  <div>
    <NuxtRouteAnnouncer />
    <TopNav variant="home" />
    <main class="wrap error">
      <p class="eyebrow">{{ eyebrow }}</p>
      <h1>{{ heading }}</h1>
      <p class="lede">{{ lede }}</p>
      <BaseButton variant="primary" @click="clearError({ redirect: '/' })">Retour à l’accueil</BaseButton>
    </main>
  </div>
</template>

<style scoped>
.error{display:grid;gap:var(--space-3);justify-items:start;padding-block:var(--space-8)}
.error h1{font-size:var(--text-3xl)}
</style>
