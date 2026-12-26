<script setup lang="ts">
import Menu from 'primevue/menu'
import type { OwnPhoto, OwnPhotos } from '#shared/types/agent'

const props = defineProps<{ propertyId: string }>()

const { public: { uploads } } = useRuntimeConfig()
const { asAccount } = useAccount()
const ask = useAsk()
const path = `/api/agent/properties/${props.propertyId}/photos`
const { data, failure, refresh, reload } = useOwnData(() => $fetch<OwnPhotos>(path))
const { blocked, notice, submit } = useSubmission()

const photos = computed(() => (data.value?.data ?? []).filter(photo => photo.type === 'image'))
const summary = computed(() => data.value?.meta ?? null)

const queue = createPhotoQueue({
  send: (file, progress, signal) => {
    const form = new FormData()
    form.append('files[]', file)
    return asAccount(sendForm(path, form, progress, signal))
  },
  sent: refresh,
  explain: error => formFailure(error).message,
  pause: error => formFailure(error).retryAfter,
  maxMb: Number(uploads.photoMaxMb),
})

usePhotoPolling(data, () => summary.value?.processing ?? 0, refresh)

useLeaveGuard(() => queue.busy.value, { title: 'Quitter cette page ?', text: 'Des photos sont en cours d’envoi. Celles qui ne sont pas arrivées seront perdues.', yes: 'Quitter', no: 'Rester' })
onBeforeUnmount(queue.stop)

const menu = useTemplateRef<InstanceType<typeof Menu>>('menu')
const chosen = ref<string | null>(null)
const place = (photo: OwnPhoto): number => photos.value.findIndex(other => other.id === photo.id) + 1

function makeMain(photo: OwnPhoto): void {
  void submit(async () => {
    await asAccount($fetch(`/api/agent/photos/${photo.id}/primary`, { method: 'POST', body: {} }))
    await refresh()
  })
}

async function remove(photo: OwnPhoto): Promise<void> {
  if (await ask({ title: `Supprimer la photo ${place(photo)} ?`, text: 'Elle est retirée du bien. Vous pourrez en ajouter une autre.', yes: 'Supprimer' })) {
    await submit(async () => {
      await asAccount($fetch(`/api/agent/photos/${photo.id}`, { method: 'DELETE' }))
      await refresh()
    })
  }
}

const choices = computed(() => {
  const photo = photos.value.find(({ id }) => id === chosen.value)
  return photo === undefined ? [] : [
    ...(photo.is_primary || photo.problem !== null ? [] : [{ label: 'Mettre en photo principale', icon: 'pi pi-star', command: () => makeMain(photo) }]),
    { label: 'Supprimer', icon: 'pi pi-trash', command: () => void remove(photo) },
  ]
})

function openMenu(event: Event, photo: OwnPhoto): void {
  chosen.value = photo.id
  menu.value?.toggle(event)
}

function pressItsButton(event: MouseEvent): void {
  if (event.target === event.currentTarget && event.target instanceof HTMLElement) {
    event.target.querySelector('button')?.click()
  }
}

const MENU_PT = {
  root: { class: 'accountmenu' },
  list: { class: 'accountmenu__list' },
  item: ({ context }: { context: { focused: boolean } }) => ({ class: ['accountmenu__item', { 'accountmenu__item--focused': context.focused }], onClick: pressItsButton }),
  itemLink: { class: 'accountmenu__link' },
}
</script>

<template>
  <section class="panel" aria-labelledby="photos-titre">
    <div class="workhead">
      <h2 id="photos-titre">Photos</h2>
      <b v-if="summary">{{ photoCountLabel(photos.length) }}</b>
    </div>

    <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />
    <template v-else-if="summary">
      <p v-if="summary.to_fix > 0" class="notice"><span><b>{{ photoCountLabel(summary.to_fix) }} à corriger avant de publier.</b> Il en faut au moins {{ summary.required }} bonnes.</span></p>
      <p v-else-if="summary.current < summary.required" class="fineprint">Ajoutez au moins {{ summary.required }} photos pour publier. La première montre le bien dans la recherche.</p>
      <p v-if="failure" class="notice" role="alert">{{ failure }}</p>
      <p v-if="notice" class="notice" role="alert">{{ notice }}</p>

      <ul v-if="photos.length + queue.items.value.length > 0" class="shots">
        <li v-for="(photo, index) in photos" :key="photo.id" :class="['shot', { 'shot--bad': photoAdvice(photo, photos) }]">
          <PhotoFrame :src="photo.problem === 'processing' ? undefined : `/api/agent/photos/${photo.id}/preview`" :media="{ ...photo, alt_text: photo.alt_text ?? `Photo ${index + 1}` }" ratio="4 / 3">
            <span v-if="photo.problem === 'processing'" class="shot__state">Préparation…</span>
            <span v-if="photo.is_primary" class="shot__main">Principale</span>
            <button type="button" class="shot__menu" :disabled="blocked" aria-haspopup="menu" :aria-label="`Actions sur la photo ${index + 1}`" @click="openMenu($event, photo)"><i class="pi pi-ellipsis-h" aria-hidden="true" /></button>
          </PhotoFrame>
          <span v-if="photoAdvice(photo, photos)" class="field__error">{{ photoAdvice(photo, photos) }}</span>
          <span v-else-if="photo.problem === 'processing'" class="fineprint">Vous pouvez continuer.</span>
        </li>
        <li v-for="item in queue.items.value" :key="`envoi-${item.key}`" :class="['shot', { 'shot--bad': item.state === 'failed' || item.state === 'refused' }]">
          <PhotoFrame ratio="4 / 3">
            <span class="shot__state">
              <template v-if="item.state === 'sending'">Envoi {{ Math.round(item.progress * 100) }} %</template>
              <template v-else-if="item.state === 'waiting'">En attente</template>
              <template v-else-if="item.state === 'failed'">Échec de l’envoi</template>
              <template v-else>Refusée</template>
            </span>
            <span v-if="item.state === 'sending'" class="shot__bar"><AgentPlaces :used="item.progress" :limit="1" :label="`Envoi de ${item.name}`" /></span>
          </PhotoFrame>
          <span class="fineprint shot__name">{{ item.name }}</span>
          <span v-if="item.reason" class="field__error" role="alert">{{ item.reason }}</span>
          <span v-if="item.reason" class="actions">
            <button v-if="item.state === 'failed'" type="button" class="link link--target" :aria-label="`Réessayer, ${item.name}`" @click="queue.retry(item.key)">Réessayer</button>
            <button type="button" class="link link--target" :aria-label="`Retirer, ${item.name}`" @click="queue.remove(item.key)">Retirer</button>
          </span>
        </li>
      </ul>

      <FileDrop label="Ajouter des photos" :hint="`JPG, PNG ou WebP. Au moins ${uploads.photoMinEdge} pixels de côté.`" :types="PHOTO_TYPES" multiple @pick="queue.add" />
    </template>

    <Menu ref="menu" popup :model="choices" aria-label="Actions sur la photo" :pt="MENU_PT">
      <template #item="{ item, props: { action } }">
        <button type="button" v-bind="action"><i :class="item.icon" aria-hidden="true" />{{ item.label }}</button>
      </template>
    </Menu>
  </section>
</template>

<style scoped>
.shots {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
.shot {
  display: grid;
  gap: var(--space-1);
  align-content: start;
}
.shot :deep(.photo) {
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
}
.shot--bad :deep(.photo) {
  border: 2px solid var(--color-danger);
}
.shot__main {
  position: absolute;
  bottom: var(--space-1);
  left: var(--space-1);
  padding: 2px var(--space-2);
  border-radius: var(--radius-chip);
  background: var(--color-ink);
  color: var(--color-surface);
  font-size: var(--text-xs);
}
.shot__menu {
  position: absolute;
  top: var(--space-1);
  right: var(--space-1);
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  background: var(--color-surface);
  color: var(--color-ink);
  cursor: pointer;
}
.shot__state {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: var(--space-2);
  color: var(--color-muted);
  font-size: var(--text-xs);
  text-align: center;
}
.shot__bar {
  position: absolute;
  right: var(--space-2);
  bottom: var(--space-2);
  left: var(--space-2);
}
.shot__name {
  overflow-wrap: anywhere;
}
@media (max-width: 639.98px) {
  .shots {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
