export function useConfirmationLink() {
  const { resendConfirmation } = useAccount()
  const { blocked, notice, submit } = useSubmission()
  const sent = ref(false)

  function resend(): void {
    void submit(async () => {
      sent.value = false
      await resendConfirmation()
      sent.value = true
    })
  }

  return { blocked, notice, sent: readonly(sent), resend }
}
