<script setup lang="ts">
import ConfirmDialog from 'primevue/confirmdialog'
import { useConfirm } from 'primevue/useconfirm'
import type { SessionEntry } from '#shared/types/account'

const { asAccount, signOutEverywhere } = useAccount()
const { blocked, notice, submit } = useSubmission()
const confirm = useConfirm()

const closed = ref<number[]>([])
const { data, error, refresh } = useFetch<{ sessions: SessionEntry[] }>('/api/auth/sessions', { key: 'account:sessions', lazy: true, server: false, getCachedData: () => undefined })
const now = new Date()
const sessions = computed(() => (data.value?.sessions ?? [])
  .filter(session => !closed.value.includes(session.id))
  .toSorted((a, b) => Number(b.is_current) - Number(a.is_current)))

function closeSession(session: SessionEntry): void {
  void submit(async () => {
    await asAccount($fetch(`/api/auth/sessions/${session.id}`, { method: 'DELETE' })).catch((failure: { statusCode?: number }) => {
      if (failure.statusCode !== 404) {
        throw failure
      }
    })
    closed.value = [...closed.value, session.id]
  })
}

function askToSignOut(): void {
  confirm.require({
    header: 'Se déconnecter partout ?',
    message: 'Tous vos appareils seront déconnectés, y compris celui-ci.',
    acceptLabel: 'Se déconnecter',
    rejectLabel: 'Annuler',
    defaultFocus: 'reject',
    accept: () => void submit(signOutEverywhere),
  })
}

const PT = {
  mask: { class: 'confirm__mask' },
  root: { class: 'confirm' },
  header: { class: 'confirm__head' },
  title: { class: 'confirm__title' },
  footer: { class: 'confirm__foot' },
  pcRejectButton: { root: { class: 'confirm__button' } },
  pcAcceptButton: { root: { class: 'confirm__button confirm__button--primary' } },
}
</script>

<template>
  <section id="sessions" class="panel" aria-labelledby="sessions-titre">
    <h2 id="sessions-titre">Sessions</h2>
    <p v-if="error" class="notice" role="alert">La liste de vos appareils est momentanément indisponible. <button type="button" class="link" @click="refresh()">Réessayer</button></p>
    <ul v-else class="sessions">
      <li v-for="session in sessions" :key="session.id">
        <span class="sessions__device"><b>{{ session.name }}</b><br><span class="fineprint">{{ session.is_current ? 'Active maintenant' : lastSeenLabel(session.last_used_at, now) }}</span></span>
        <span v-if="session.is_current" class="tag">Cet appareil</span>
        <BaseButton v-else :aria-label="`Déconnecter ${session.name}`" :disabled="blocked" @click="closeSession(session)">Déconnecter</BaseButton>
      </li>
    </ul>
    <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
    <div><BaseButton :disabled="blocked" @click="askToSignOut">Se déconnecter partout</BaseButton></div>
    <ConfirmDialog :pt="PT" :closable="false" :draggable="false" />
  </section>
</template>

<style>
.sessions {
  margin: 0;
  padding: 0;
  list-style: none;
}
.sessions li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-block: var(--space-3);
  border-top: 1px solid var(--color-hairline);
}
.sessions li:first-child {
  border-top: 0;
}
.sessions__device {
  min-width: 0;
  overflow-wrap: anywhere;
}
.confirm__mask {
  padding: var(--space-4);
  background: color-mix(in srgb, var(--color-ink) 45%, transparent);
}
.confirm {
  display: grid;
  gap: var(--space-4);
  width: min(420px, 100%);
  padding: var(--space-5);
  border-radius: var(--radius-card);
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: var(--shadow-overlay);
}
.confirm__title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--text-xl);
}
.confirm__foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-3);
}
.confirm__button {
  min-height: 44px;
  padding: 0 var(--space-4);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  background: var(--color-surface);
  color: var(--color-ink);
  font: 600 var(--text-sm)/1 var(--font-ui);
  cursor: pointer;
}
.confirm__button--primary {
  border-color: var(--color-action);
  background: var(--color-action);
  color: var(--color-surface);
}
</style>
