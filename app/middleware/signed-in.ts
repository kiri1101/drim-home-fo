export default defineNuxtRouteMiddleware((to) => {
  if (useAccount().account.value === null) {
    return navigateTo({ path: '/connexion', query: { retour: to.fullPath } })
  }
})
