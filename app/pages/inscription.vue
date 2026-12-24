<script setup lang="ts">
import type { DataEnvelope, LocationNode } from '#shared/types/api'
import type { SignUpForm } from '#shared/types/account'
import type NeighbourhoodPicker from '~/components/NeighbourhoodPicker.vue'

const ROLES = [{ value: 'renter', label: 'Je cherche un logement' }, { value: 'agent', label: 'Je suis agent' }]
const COUNTRY_CODES = ['CM', 'CF', 'TD', 'GQ', 'GA', 'CG']

const route = useRoute()
const { signUp } = useAccount()
const { signInLink } = useAccountLinks()
const { blocked, errors, notice, submit } = useSubmission()

const role = ref(route.query.role === 'agent' ? 'agent' : 'renter')
const isAgent = computed(() => role.value === 'agent')
const firstName = ref('')
const lastName = ref('')
const email = ref('')
const phone = ref('')
const country = ref('CM')
const password = ref('')
const confirmation = ref('')
const agencyName = ref('')
const areas = ref<{ zones: string[], proposals: string[] }>({ zones: [], proposals: [] })
const picker = useTemplateRef<InstanceType<typeof NeighbourhoodPicker>>('picker')

const countryNames = new Intl.DisplayNames(['fr'], { type: 'region' })
const countries = COUNTRY_CODES
  .map(code => ({ id: code, name: countryNames.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
const countryId = useId()

const { data: tree, error: treeError, execute: loadTree } = useFetch<DataEnvelope<LocationNode[]>>('/api/locations/tree', { key: 'ref:tree', lazy: true, immediate: isAgent.value })
const places = computed(() => neighbourhoods(tree.value?.data ?? []))
watch(isAgent, (agent) => {
  if (agent && !tree.value) {
    void loadTree()
  }
})

const comeBackTo = computed(() => safeReturnPath(route.query.retour))
const referralDropped = ref(false)

function filledForm(): SignUpForm {
  const referral = route.query.parrain
  return {
    role: isAgent.value ? 'agent' : 'renter',
    first_name: firstName.value,
    last_name: lastName.value,
    email: email.value,
    phone: phone.value.trim() || undefined,
    country_iso_code: country.value,
    password: password.value,
    password_confirmation: confirmation.value,
    referral_code: typeof referral === 'string' && referral !== '' ? referral : undefined,
    ...(isAgent.value && { agency_name: agencyName.value, zone_coverage: areas.value.zones, zone_proposals: areas.value.proposals }),
  }
}

function send(): void {
  void submit(async () => {
    picker.value?.addProposal()
    await nextTick()
    const answer = await signUp(filledForm())
    referralDropped.value = answer.referralDropped
    if (!answer.referralDropped) {
      await navigateTo(comeBackTo.value)
    }
  })
}

useSeoMeta({ title: 'Créer un compte · DrymHome' })
</script>

<template>
  <div>
    <TopNav variant="account" />
    <AuthCard :title="referralDropped ? 'Votre compte est créé' : 'Créer un compte'">
      <template #brand>
        <template v-if="isAgent">
          <p class="eyebrow">Pour les agents</p>
          <h2>Publiez vos biens gratuitement</h2>
          <p class="lede">Préparez vos annonces dès aujourd’hui. Elles passent en ligne une fois votre identité validée.</p>
          <ul>
            <li><TrustBadge label="Vérifié" />Votre badge d’identité vérifiée rassure les locataires.</li>
            <li><TrustBadge label="Enregistré" />Les visites confirmées construisent votre score de confiance.</li>
          </ul>
        </template>
        <template v-else>
          <p class="eyebrow">DrymHome</p>
          <h2>Des agents vérifiés, des visites enregistrées</h2>
          <ul>
            <li><TrustBadge label="Vérifié" />L’identité de chaque agent est contrôlée par une personne.</li>
            <li><TrustBadge label="Enregistré" />Chaque visite est confirmée par vous et par l’agent.</li>
            <li><TrustBadge label="Authentique" />Les avis viennent uniquement de personnes qui ont visité.</li>
          </ul>
        </template>
      </template>

      <template v-if="referralDropped">
        <p class="notice" role="status">Le code de parrainage n’a pas été reconnu : votre compte a été créé sans.</p>
        <BaseButton variant="primary" block :to="comeBackTo">Continuer</BaseButton>
      </template>

      <template v-else>
        <form ref="form" method="post" @submit.prevent="send">
          <div class="field">
            <span class="field__label" aria-hidden="true">Vous êtes</span>
            <SegmentedControl v-model="role" legend="Vous êtes" :options="ROLES" block />
          </div>
          <div class="row-2">
            <InputField v-model="firstName" label="Prénom" :error="errors.first_name" autocomplete="given-name" required />
            <InputField v-model="lastName" label="Nom" :error="errors.last_name" autocomplete="family-name" required />
          </div>
          <div class="field">
            <InputField v-model="email" label="Adresse e-mail" :error="errors.email" type="email" autocomplete="email" autocapitalize="none" inputmode="email" spellcheck="false" required />
            <p v-if="errors.email" class="linkline linkline--start">
              <NuxtLink :to="signInLink" class="link">Se connecter</NuxtLink> ou <NuxtLink to="/mot-de-passe-oublie" class="link">réinitialiser le mot de passe</NuxtLink>
            </p>
          </div>
          <template v-if="isAgent">
            <InputField v-model="agencyName" label="Nom de votre agence" hint="Le nom sous lequel vous exercez, même seul." :error="errors.agency_name" autocomplete="organization" required />
            <NeighbourhoodPicker ref="picker" v-model="areas" :neighbourhoods="places" :error="errors.zone_coverage ?? errors.zone_proposals" :unavailable="treeError !== undefined" />
          </template>
          <InputField v-model="phone" label="Téléphone" optional :error="errors.phone" type="tel" autocomplete="tel" placeholder="+237 6XX XX XX XX" />
          <InputFrame :id="countryId" v-slot="{ invalid }" label="Pays" hint="Il détermine les annonces que vous voyez." :error="errors.country_iso_code">
            <InputSelect v-model="country" :options="countries" :label-id="countryId" :aria-labelledby="`${countryId}-label`" :invalid="invalid" />
          </InputFrame>
          <InputPassword v-model="password" label="Mot de passe" hint="8 caractères minimum." :error="errors.password" autocomplete="new-password" minlength="8" required />
          <InputField v-model="confirmation" label="Confirmer le mot de passe" :error="errors.password_confirmation" type="password" autocomplete="new-password" required />
          <p class="fineprint">En continuant, vous acceptez les Conditions et la Politique de confidentialité.</p>
          <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
          <BaseButton variant="primary" type="submit" block :disabled="blocked">{{ isAgent ? 'Créer mon compte agent' : 'Créer mon compte' }}</BaseButton>
        </form>
        <p class="linkline">Déjà un compte ? <NuxtLink :to="signInLink" class="link">Se connecter</NuxtLink></p>
      </template>
    </AuthCard>
  </div>
</template>

<style scoped>
.row-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-3);
}
.linkline--start {
  text-align: start;
}
@media (max-width: 639.98px) {
  .row-2 {
    grid-template-columns: 1fr;
  }
}
</style>
