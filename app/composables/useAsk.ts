import { useConfirm } from 'primevue/useconfirm'

export interface Question { title: string, text: string, yes: string, no?: string }

export function useAsk() {
  const confirm = useConfirm()
  return ({ title, text, yes, no = 'Annuler' }: Question): Promise<boolean> => new Promise((answer) => {
    confirm.require({
      header: title,
      message: text,
      acceptLabel: yes,
      rejectLabel: no,
      defaultFocus: 'reject',
      accept: () => answer(true),
      reject: () => answer(false),
      onHide: () => answer(false),
    })
  })
}
