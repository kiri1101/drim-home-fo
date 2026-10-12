<script setup lang="ts">
/**
 * Phase B only. The server routes serve captured responses; a filter
 * combination that was not captured has no answer. Says so plainly rather than
 * pretending the search is empty. Deleted at integration.
 */
</script>

<template>
  <div class="fixture-notice" role="status">
    <p><b>Données de démonstration.</b> Cette combinaison de filtres n’a pas été capturée pour la Phase B. Essayez une autre recherche, ou <NuxtLink to="/recherche">revenez à toutes les annonces</NuxtLink>.</p>
  </div>
</template>

<style scoped>
.fixture-notice{margin-block:var(--space-6);padding:var(--space-4);border:1px dashed var(--color-border-control);border-radius:var(--radius-card);background:var(--color-surface);max-width:60ch}
.fixture-notice p{margin:0}
.fixture-notice a{color:var(--color-action)}
</style>
