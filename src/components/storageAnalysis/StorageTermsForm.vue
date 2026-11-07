<template>
  <form class="storage-terms" @submit.prevent="save">
    <p class="storage-terms__intro">
      Condizioni di stoccaggio per <strong>{{ productName }}</strong
      >. Valgono per questo prodotto in tutti i panel del workspace. Sono dati
      inseriti da te, non della borsa.
    </p>
    <div v-if="!costUnit" class="storage-terms__error">
      Unità del prodotto sconosciuta: il costo di stoccaggio non si può
      esprimere nella stessa unità del prezzo.
    </div>
    <template v-else>
      <div class="storage-terms__grid">
        <label>
          <span>Consegna (inizio campagna)</span>
          <input
            v-model="draft.start"
            class="form-control"
            placeholder="gg/mm"
            maxlength="5"
          />
        </label>
        <label>
          <span>Stoccaggio a pagamento dal</span>
          <input
            v-model="draft.payFrom"
            class="form-control"
            placeholder="gg/mm"
            maxlength="5"
          />
        </label>
        <label>
          <span>Vendita entro il</span>
          <input
            v-model="draft.sellBy"
            class="form-control"
            placeholder="gg/mm"
            maxlength="5"
          />
        </label>
        <label>
          <span>Quota ({{ costUnit }})</span>
          <input
            v-model="draft.cost"
            class="form-control"
            type="number"
            min="0"
            step="0.01"
          />
        </label>
        <label>
          <span>Per</span>
          <select v-model="draft.period" class="form-control">
            <option value="week">settimana (ogni settimana iniziata)</option>
            <option value="month">mese (ogni mese iniziato, intero)</option>
          </select>
        </label>
      </div>
      <p class="storage-terms__hint">
        Prezzo alla consegna = prima quotazione dalla data di consegna in poi (i
        prodotti che spariscono dal listino ricompaiono alla raccolta). Le
        settimane si contano dal giorno di inizio pagamento, i mesi dal giorno
        del mese di inizio pagamento.
      </p>
      <div v-if="validationError" class="storage-terms__error">
        {{ validationError }}
      </div>
      <div class="storage-terms__actions">
        <button v-if="hasTerms" type="button" class="btn -text" @click="remove">
          Rimuovi condizioni
        </button>
        <button
          v-if="cancelable"
          type="button"
          class="btn -text"
          @click="$emit('done')"
        >
          Annulla
        </button>
        <button type="submit" class="btn -green" :disabled="!!validationError">
          Salva
        </button>
      </div>
    </template>
  </form>
</template>

<script lang="ts">
import { Component, Vue, Watch } from 'vue-property-decorator'
import { StorageTerms, campaignDates } from '@/utils/agriAnalysis'
import { costUnitOf, formatMonthDay, toMonthDay } from './format'

@Component({
  name: 'StorageTermsForm',
  props: {
    market: {
      type: String,
      required: true
    },
    cancelable: {
      type: Boolean,
      default: false
    }
  }
})
export default class StorageTermsForm extends Vue {
  market: string
  cancelable: boolean

  draft = {
    start: '',
    payFrom: '',
    sellBy: '',
    cost: '',
    period: 'week'
  }

  get product() {
    return this.$store.getters['agri/getProduct'](this.market)
  }

  get productName() {
    return this.product ? `${this.product.name} (${this.market})` : this.market
  }

  get costUnit() {
    return costUnitOf(this.product && this.product.unit)
  }

  get terms(): StorageTerms {
    const all = this.$store.state.settings.storageTerms || {}
    return all[this.market] || null
  }

  get hasTerms() {
    return !!this.terms
  }

  get parsed(): StorageTerms | string {
    const start = toMonthDay(this.draft.start)
    const payFrom = toMonthDay(this.draft.payFrom)
    const sellBy = toMonthDay(this.draft.sellBy)
    const cost = Number(this.draft.cost)

    if (!start || !payFrom || !sellBy) {
      return 'Date nel formato gg/mm (il 29/02 non è ammesso: non c’è ogni anno).'
    }

    if (this.draft.cost === '' || !isFinite(cost) || cost < 0) {
      return 'La quota deve essere un numero maggiore o uguale a 0.'
    }

    const terms: StorageTerms = {
      start,
      payFrom,
      sellBy,
      cost,
      period: this.draft.period as StorageTerms['period']
    }

    try {
      campaignDates(terms, 2001)
    } catch (error) {
      return error.message[0].toUpperCase() + error.message.slice(1) + '.'
    }

    return terms
  }

  get validationError() {
    return typeof this.parsed === 'string' ? this.parsed : null
  }

  @Watch('terms', { immediate: true })
  resetDraft() {
    const terms = this.terms

    this.draft = terms
      ? {
          start: formatMonthDay(terms.start),
          payFrom: formatMonthDay(terms.payFrom),
          sellBy: formatMonthDay(terms.sellBy),
          cost: terms.cost.toString(),
          period: terms.period
        }
      : { start: '', payFrom: '', sellBy: '', cost: '', period: 'week' }
  }

  save() {
    if (typeof this.parsed === 'string') {
      return
    }

    this.$store.commit('settings/SET_STORAGE_TERMS', {
      market: this.market,
      terms: this.parsed
    })
    this.$emit('done')
  }

  remove() {
    this.$store.commit('settings/SET_STORAGE_TERMS', {
      market: this.market,
      terms: null
    })
    this.$emit('done')
  }
}
</script>

<style lang="scss" scoped>
.storage-terms {
  padding: 0.5rem;

  &__intro,
  &__hint {
    color: var(--theme-color-o75);
    margin: 0 0 0.5rem;
  }

  &__hint {
    font-size: 11px;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 0.5rem;
    margin-bottom: 0.5rem;

    label {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;

      span {
        font-size: 11px;
        color: var(--theme-color-o75);
      }
    }
  }

  &__error {
    color: var(--theme-sell-base);
    margin-bottom: 0.5rem;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
}
</style>
