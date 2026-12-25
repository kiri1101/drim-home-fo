export default defineNuxtRouteMiddleware((to) => {
  if (useAccount().account.value !== null && to.query.reinitialise !== '1') {
    return navigateTo(safeReturnPath(to.query.retour))
  }
})
