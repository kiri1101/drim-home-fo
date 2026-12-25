<script setup lang="ts">
definePageMeta({ middleware: 'signed-in' })

const { account, details, failure, refresh } = useAccount()

const { data: identity } = useOwnData(useIdentityState())

if (import.meta.client && !useNuxtApp().isHydrating) {
  void refresh()
}

watch(account, (now) => {
  if (now === null) {
    void navigateTo(withReturnPath('/connexion', '/compte'))
  }
})

useSeoMeta({ title: 'Mon compte · DrymHome' })
</script>

<template>
  <div>
    <TopNav variant="account" />
    <main class="account">
      <h1>Mon compte</h1>
      <template v-if="account">
        <AccountStatus v-if="account.publishing" :status="account.publishing" :being-checked="identity === 'pending'" />
        <template v-if="details">
          <AccountProfile :key="details.id" :user="details" :editable="account.emailConfirmed" />
          <AccountEmail :user="details" :confirmed="account.emailConfirmed" />
          <AccountSessions />
        </template>
        <div v-else-if="failure" class="account__failure">
          <p class="notice" role="alert">{{ failure }}</p>
          <BaseButton @click="refresh">Réessayer</BaseButton>
        </div>
        <p v-else class="fineprint" role="status">Chargement de votre compte…</p>
      </template>
    </main>
  </div>
</template>

<style scoped>
.account {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-5);
  max-width: 760px;
  margin-inline: auto;
  padding: var(--space-5) var(--space-4) var(--space-7);
}
.account h1 {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--text-2xl);
}
.account__failure {
  display: grid;
  gap: var(--space-3);
  justify-items: start;
}
</style>
