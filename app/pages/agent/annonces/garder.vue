<script setup lang="ts">
import type { OwnListingPage } from '#shared/types/agent'

definePageMeta({ middleware: ['signed-in', 'agent'] })
useSeoMeta({ title: 'Choisir les annonces à garder · DrymHome' })

const PER_PAGE = 100
const { asAccount } = useAccount()
const said = useSaid()
const live = (page: number) => $fetch<OwnListingPage>('/api/agent/listings', { query: { status: 'active', page, per_page: PER_PAGE } })
const { data, failure, refresh, reload } = useOwnData(async () => {
  const first = await live(1)
  const others = await Promise.all(Array.from({ length: first.meta.last_page - 1 }, (_, index) => live(index + 2)))
  return { end: first.meta.plan_end, listings: bestFirst([first, ...others].flatMap(page => page.data)) }
})

const picked = ref<string[]>([])
const saved = ref<string[] | null>(null)
watch(data, (now) => {
  if (now) {
    const kept = now.listings.filter(listing => listing.is_kept).map(listing => listing.id)
    picked.value = saved.value === null ? kept : picked.value.filter(id => now.listings.some(listing => listing.id === id))
    saved.value = kept
  }
}, { flush: 'sync' })

const limit = computed(() => data.value?.end?.keep_limit ?? 0)
const listings = computed(() => data.value?.listings ?? [])
const nothing = computed(() => {
  if (!data.value?.end) {
    return 'Vous n’avez rien à choisir : aucune formule payante ne se termine sur votre compte.'
  }
  if (listings.value.length <= limit.value) {
    return 'Vous n’avez rien à choisir : toutes vos annonces en ligne le resteront.'
  }
  return limit.value === 0 ? `Vous n’avez rien à choisir : la formule gratuite ne permet aucune annonce en ligne. Les vôtres iront dans vos brouillons le ${dayLabel(data.value.end.comes_down_on)}.` : null
})
const chosenLabel = computed(() => `${picked.value.length} sur ${limit.value} ${plural(picked.value.length, 'choisie', 'choisies')}`)
const changed = computed(() => saved.value !== null && [...picked.value].sort().join() !== [...saved.value].sort().join())

const { blocked, notice, submit } = useSubmission()
useLeaveGuard(() => changed.value, { title: 'Quitter sans enregistrer ?', text: 'Votre choix ne sera pas pris en compte.', yes: 'Quitter', no: 'Rester' })

function save(): void {
  void submit(async () => {
    const wanted = [...picked.value]
    try {
      await asAccount($fetch('/api/agent/kept-listings', { method: 'PUT', body: { listings: wanted } }))
    } catch (error) {
      await refresh()
      throw error
    }
    saved.value = wanted
    await navigateTo('/agent/annonces')
    said('Votre choix est enregistré.')
  })
}
</script>

<template>
  <AgentShell current="listings" to-do="choisir vos annonces" narrow>
    <template #head>
      <div>
        <h1>Quelles annonces garder en ligne ?</h1>
        <p v-if="data?.end && !nothing" class="lede">Le {{ dayLabel(data.end.comes_down_on) }}, votre compte passe à la formule gratuite : {{ formatCount(limit, 'annonce', 'annonces') }} en ligne. Les autres iront dans vos brouillons. Rien n’est supprimé.</p>
      </div>
    </template>

    <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />
    <template v-else-if="nothing">
      <p>{{ nothing }}</p>
      <div><BaseButton to="/agent/annonces">Voir mes annonces</BaseButton></div>
    </template>
    <template v-else>
      <div class="rows">
        <b aria-live="polite">{{ chosenLabel }}</b>
        <AgentPlaces :used="picked.length" :limit="limit" :label="chosenLabel" />
      </div>
      <ul class="rows">
        <li v-for="listing in listings" :key="listing.id">
          <AgentPickRow v-model="picked" :listing="listing" :disabled="blocked || (!picked.includes(listing.id) && picked.length >= limit)" />
        </li>
      </ul>
      <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
      <div><BaseButton variant="primary" :disabled="blocked || !changed" @click="save">Enregistrer mon choix</BaseButton></div>
      <p class="fineprint">Vous pouvez changer d’avis jusqu’au {{ dayLabel(data.end!.online_until) }}. Sans choix de votre part, nous gardons les annonces les plus enregistrées, puis celles qui reçoivent le plus de demandes de visite.</p>
    </template>
  </AgentShell>
</template>
