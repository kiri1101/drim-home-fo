export default defineNuxtRouteMiddleware(() => {
  if (!useAccount().account.value?.publishing) {
    return navigateTo('/compte')
  }
})
