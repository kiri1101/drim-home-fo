import { useToast } from 'primevue/usetoast'
import type { RouteLocationRaw } from 'vue-router'

const ACTIONS = {
  save: { toDo: 'enregistrer cette annonce', soon: 'L’enregistrement des annonces arrive bientôt.' },
  visit: { toDo: 'demander une visite', soon: 'Les demandes de visite arrivent bientôt.' },
  message: { toDo: 'écrire à cet agent', soon: 'Les messages arrivent bientôt.' },
  alert: { toDo: 'créer une alerte', soon: 'Les alertes arrivent bientôt.' },
}

export function useMemberAction(action: keyof typeof ACTIONS, signIn: () => RouteLocationRaw) {
  const { account } = useAccount()
  const toast = useToast()

  function explain(): void {
    const { toDo, soon } = ACTIONS[action]
    toast.removeAllGroups()
    toast.add({ summary: account.value?.emailConfirmed ? soon : `Confirmez votre adresse e-mail pour ${toDo}.`, life: 8000 })
  }

  return computed<{ to?: RouteLocationRaw, onClick?: () => void }>(() => account.value === null ? { to: signIn() } : { onClick: explain })
}
