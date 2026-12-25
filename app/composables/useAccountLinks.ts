export function useAccountLinks() {
  const route = useRoute()
  const error = useError()
  const comeBackTo = computed(() => error.value ? undefined : pageToComeBackTo(route))
  const { account } = useAccount()
  return {
    agentLink: computed(() => account.value?.publishing ? { to: '/agent', label: 'Espace agent' } : { to: '/#agents', label: 'Pour les agents' }),
    signInLink: computed(() => withReturnPath('/connexion', comeBackTo.value)),
    forgotLink: computed(() => withReturnPath('/mot-de-passe-oublie', comeBackTo.value)),
    signUpLink: computed(() => withReturnPath('/inscription', comeBackTo.value)),
  }
}
