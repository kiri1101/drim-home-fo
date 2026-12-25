export function useAccountLinks() {
  const route = useRoute()
  const error = useError()
  const comeBackTo = computed(() => error.value ? undefined : pageToComeBackTo(route))
  return {
    signInLink: computed(() => withReturnPath('/connexion', comeBackTo.value)),
    forgotLink: computed(() => withReturnPath('/mot-de-passe-oublie', comeBackTo.value)),
    signUpLink: computed(() => withReturnPath('/inscription', comeBackTo.value)),
  }
}
