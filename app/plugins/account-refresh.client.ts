export default defineNuxtPlugin((nuxtApp) => {
  const { account, refresh } = useAccount()
  nuxtApp.hook('app:mounted', () => {
    if (account.value !== null) {
      void refresh()
    }
  })
})
