<script setup lang="ts">
import type { DocumentType, IdentityCheck } from '#shared/types/agent'

definePageMeta({ middleware: 'signed-in' })
useSeoMeta({ title: 'Mon identité · DrymHome' })

const DOCUMENTS = [{ value: 'cni', label: 'Carte d’identité' }, { value: 'passport', label: 'Passeport' }]

const { public: { uploads } } = useRuntimeConfig()
const maxMb = Number(uploads.documentMaxMb)
const { account, asAccount } = useAccount()
const { data, failure, reload } = useOwnData(() => $fetch<{ check: IdentityCheck | null }>('/api/identity'))
const { blocked, pending, errors, notice, submit } = useSubmission()

const isAgent = computed(() => Boolean(account.value?.publishing))
const check = computed(() => data.value?.check ?? null)
const sendingAgain = ref(false)
const waiting = computed(() => check.value?.cooldown_until ?? null)
const formShown = computed(() => data.value !== null && (check.value === null || (check.value.status === 'rejected' && sendingAgain.value)))

const kind = ref<DocumentType>('cni')
const number = ref('')
const front = shallowRef<File | null>(null)
const back = shallowRef<File | null>(null)
const portrait = shallowRef<File | null>(null)
const progress = ref(0)

function missingFields(): Record<string, string> {
  const wanted: [string, File | null, readonly string[], string][] = [
    ['document_file', front.value, DOCUMENT_TYPES, 'Ajoutez votre document.'],
    ...(kind.value === 'cni' ? [['document_back_file', back.value, DOCUMENT_TYPES, 'Ajoutez le verso de votre carte.'] as [string, File | null, readonly string[], string]] : []),
    ['selfie_file', portrait.value, PORTRAIT_TYPES, 'Ajoutez une photo de vous.'],
  ]
  const found: Record<string, string> = number.value.trim() === '' ? { document_number: 'Indiquez le numéro du document.' } : {}
  for (const [field, file, types, missing] of wanted) {
    const problem = file === null ? missing : fileProblem(file, types, maxMb)
    if (problem !== null) {
      found[field] = problem
    }
  }
  return found
}

function send(): void {
  void submit(async () => {
    const missing = missingFields()
    if (Object.keys(missing).length > 0) {
      throw refuseFields(missing)
    }
    const form = new FormData()
    form.append('document_type', kind.value)
    form.append('document_number', number.value.trim())
    form.append('document_file', front.value!)
    if (kind.value === 'cni') {
      form.append('document_back_file', back.value!)
    }
    form.append('selfie_file', portrait.value!)
    progress.value = 0
    data.value = await asAccount(sendForm<{ check: IdentityCheck }>('/api/identity', form, (share) => {
      progress.value = share
    }))
    sendingAgain.value = false
  })
}
</script>

<template>
  <AgentShell current="identity" to-do="vérifier votre identité" narrow>
    <template #head>
      <div>
        <h1>{{ check?.status === 'approved' ? 'Votre identité' : 'Vérifiez votre identité' }}</h1>
        <p v-if="check?.status !== 'approved'" class="lede">Une personne de notre équipe compare vos documents à votre nom.<template v-if="isAgent"> Vous pouvez préparer vos annonces en attendant.</template></p>
      </div>
    </template>

    <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />

    <section v-if="check?.status === 'pending'" class="panel" aria-label="État de la vérification">
      <div class="identity__status" role="status">
        <b>Vérification en cours</b>
        <p class="fineprint">Documents envoyés le {{ dayLabel(check.created_at) }}. Nous vous écrirons par e-mail dès que c’est fait.</p>
      </div>
      <p><template v-if="isAgent">En attendant, préparez vos biens, vos photos et vos annonces. </template>Votre nom ne peut pas changer pendant la vérification.</p>
      <div v-if="isAgent"><BaseButton variant="primary" to="/agent/annonces/nouvelle">Préparer une annonce</BaseButton></div>
    </section>

    <section v-else-if="check?.status === 'approved'" class="panel" aria-label="État de la vérification">
      <div role="status"><TrustBadge label="Identité vérifiée" /></div>
      <template v-if="isAgent">
        <p>{{ account?.publishing === 'suspended' ? 'La publication est désactivée sur votre compte. Le motif est dans l’e-mail que nous vous avons envoyé.' : 'Vous pouvez publier vos annonces. Le badge apparaît sur chacune d’elles.' }}</p>
        <div><BaseButton variant="primary" to="/agent/annonces">Voir mes annonces</BaseButton></div>
      </template>
      <template v-else>
        <p>Vous pouvez demander des visites, et donner un avis après chacune.</p>
        <div><BaseButton variant="primary" to="/recherche">Explorer les annonces</BaseButton></div>
      </template>
    </section>

    <section v-else-if="check?.status === 'rejected' && !sendingAgain" class="panel" aria-label="État de la vérification">
      <p class="notice"><span><b>Nous n’avons pas pu vérifier ces documents.</b><template v-if="check.rejection_reason"><br>Motif : {{ check.rejection_reason }}</template></span></p>
      <p v-if="isAgent" class="fineprint">Vos brouillons sont conservés.</p>
      <p v-if="waiting">Vous pourrez envoyer de nouveaux documents à partir du {{ momentLabel(waiting) }}.</p>
      <div v-else><BaseButton variant="primary" @click="sendingAgain = true">Envoyer de nouveaux documents</BaseButton></div>
    </section>

    <section v-if="formShown" class="panel" aria-label="Vos documents">
      <form ref="form" novalidate @submit.prevent="send">
        <div class="field">
          <span class="field__label">Votre document</span>
          <SegmentedControl v-model="kind" legend="Votre document" :options="DOCUMENTS" block />
          <span v-if="errors.document_type" class="field__error">{{ errors.document_type }}</span>
        </div>
        <InputField v-model="number" label="Numéro du document" :hint="kind === 'cni' ? 'Tel qu’il est écrit sur la carte.' : 'Tel qu’il est écrit sur le passeport.'" :error="errors.document_number" maxlength="50" autocomplete="off" />
        <div :class="{ fieldpair: kind === 'cni' }">
          <InputFile v-model="front" :label="kind === 'cni' ? 'Recto' : 'Page avec votre photo'" :add="kind === 'cni' ? 'Ajouter le recto' : 'Ajouter la page'" :hint="`JPG, PNG ou PDF, ${maxMb} Mo au plus`" :types="DOCUMENT_TYPES" :max-mb="maxMb" :error="errors.document_file" />
          <InputFile v-if="kind === 'cni'" v-model="back" label="Verso" add="Ajouter le verso" :hint="`JPG, PNG ou PDF, ${maxMb} Mo au plus`" :types="DOCUMENT_TYPES" :max-mb="maxMb" :error="errors.document_back_file" />
        </div>
        <InputFile v-model="portrait" label="Une photo de vous" add="Prendre ou choisir une photo" :hint="`Visage découvert, bien éclairé. JPG ou PNG, ${maxMb} Mo au plus`" :types="PORTRAIT_TYPES" :max-mb="maxMb" :error="errors.selfie_file" />
        <p class="notice">Vos documents ne sont jamais publiés. Seule notre équipe de vérification peut les voir.</p>
        <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
        <BaseButton type="submit" variant="primary" :disabled="blocked">{{ pending ? `Envoi ${Math.round(progress * 100)} %` : 'Envoyer mes documents' }}</BaseButton>
      </form>
    </section>
  </AgentShell>
</template>

<style scoped>
.identity__status {
  display: grid;
  gap: var(--space-1);
  padding-left: var(--space-3);
  border-left: 4px solid var(--color-warning);
}
.identity__status b {
  color: var(--color-warning);
}
</style>
