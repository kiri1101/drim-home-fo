export function useAccountLinks() {
  const route = useRoute()
  const error = useError()
  const comeBackTo = computed(() => error.value ? undefined : pageToComeBackTo(route))
  return {
    signInLink: computed(() => withReturnPath('/connexion', comeBackTo.value)),
    signUpLink: computed(() => withReturnPath('/inscription', comeBackTo.value)),
  }
}
