import { useToast } from 'primevue/usetoast'

export function useSaid() {
  const toast = useToast()
  return (summary: string): void => {
    toast.removeAllGroups()
    toast.add({ summary, life: 8000 })
  }
}
