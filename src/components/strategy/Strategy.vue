<template>
  <div class="pane-strategy">
    <pane-header
      ref="paneHeader"
      :paneId="paneId"
      :settings="() => import('@/components/strategy/StrategyDialog.vue')"
    >
      <i class="icon-info pane-strategy__info" v-tippy :title="methodNote"></i>
    </pane-header>

    <div v-if="!market" class="pane-strategy__message">
      Scegli un prodotto con la lente in alto a destra.
    </div>
    <div v-else-if="!terms || editing" class="pane-strategy__form">
      <storage-terms-form
        :market="market"
        :cancelable="!!terms"
        @done="editing = false"
      />
    </div>
    <template v-else>
      <div class="pane-strategy__params">
        <label>
          <span>Costo di produzione ({{ costUnit }})</span>
          <input
            class="form-control"
            type="number"
            min="0"
            step="0.01"
            :value="settings.productionCost"
            @change="setNumber('productionCost', $event)"
          />
        </label>
        <label>
          <span>Take profit</span>
          <span class="pane-strategy__pair">
            <input
              class="form-control"
              type="number"
              min="0"
              step="0.01"
              placeholder="nessuno"
              :value="settings.takeProfit"
              @change="setNumber('takeProfit', $event)"
            />
            <select
              class="form-control"
              :value="settings.takeProfitUnit"
              @change="setParam('takeProfitUnit', $event.target.value)"
            >
              <option value="eur">{{ costUnit }}</option>
              <option value="pct">%</option>
            </select>
          </span>
        </label>
        <label>
          <span>Stop loss</span>
          <span class="pane-strategy__pair">
            <input
              class="form-control"
              type="number"
              min="0"
              step="0.01"
              placeholder="nessuno"
              :value="settings.stopLoss"
              @change="setNumber('stopLoss', $event)"
            />
            <select
              class="form-control"
              :value="settings.stopLossUnit"
              @change="setParam('stopLossUnit', $event.target.value)"
            >
              <option value="eur">{{ costUnit }}</option>
              <option value="pct">%</option>
            </select>
          </span>
        </label>
        <button
          type="button"
          class="btn -text -small"
          title="Condizioni di stoccaggio"
          @click="editing = true"
        >
          <i class="icon-edit"></i>
        </button>
      </div>
      <div class="pane-strategy__terms">
        Consegna {{ fmtMonthDay(terms.start) }} · stoccaggio
        {{ fmt(terms.cost) }} {{ costUnit }}
        {{ terms.period === 'week' ? 'a settimana' : 'al mese' }} dal
        {{ fmtMonthDay(terms.payFrom) }} · vendita entro il
        {{ fmtMonthDay(terms.sellBy) }}
      </div>

      <div v-if="error" class="pane-strategy__message -error">{{ error }}</div>
      <div v-else-if="loading" class="pane-strategy__message">Caricamento…</div>
      <div v-else-if="!valid" class="pane-strategy__message">
        Inserisci il costo di produzione ({{ costUnit }}) per eseguire il
        backtest.
      </div>
      <div v-else-if="!simulation" class="pane-strategy__message">
        Nessuna quotazione di {{ market }} tra consegna e data limite.
      </div>
      <template v-else>
        <div class="pane-strategy__levels">{{ levelsText }}</div>
        <div class="pane-strategy__summary">
          <div
            v-for="(line, index) of summary"
            :key="index"
            v-html="line"
          ></div>
        </div>
        <div class="pane-strategy__table">
          <table>
            <thead>
              <tr>
                <th>Campagna</th>
                <th>Uscita</th>
                <th>Motivo</th>
                <th>Prezzo</th>
                <th>Stoccaggio</th>
                <th>Netto</th>
                <th>Margine</th>
                <th>vs consegna</th>
                <th>vs migliore</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r of simulation.results"
                :key="r.campaign.label"
                :class="'-' + r.campaign.status"
              >
                <th>
                  {{ r.campaign.label }}
                  <small v-if="statusLabel(r)">{{ statusLabel(r) }}</small>
                </th>
                <td>{{ formatDate(r.exit.date) }}</td>
                <td>{{ reasonLabel(r.reason) }}</td>
                <td>{{ fmt(r.exit.price) }}</td>
                <td>{{ fmt(r.exit.cost) }}</td>
                <td>{{ fmt(r.exit.net) }}</td>
                <td :class="signClass(r.margin)">
                  {{ signed(r.margin) }}
                  <small v-if="r.marginPct !== null"
                    >({{ signed(r.marginPct) }}%)</small
                  >
                </td>
                <td :class="signClass(r.vsDelivery)">
                  {{ signed(r.vsDelivery) }}
                </td>
                <td :class="signClass(r.vsBest)">{{ signed(r.vsBest) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>
  </div>
</template>

<script lang="ts">
import { Component, Mixins, Watch } from 'vue-property-decorator'

import PaneMixin from '@/mixins/paneMixin'
import PaneHeader from '../panes/PaneHeader.vue'
import StorageTermsForm from '../storageAnalysis/StorageTermsForm.vue'
import {
  LATE_DELIVERY_DAYS,
  StorageTerms,
  StrategyParams,
  StrategyResult,
  computeStorage,
  simulateStrategy,
  strategyLevels
} from '@/utils/agriAnalysis'
import { isAgriMarket } from '@/services/productsService'
import {
  costUnitOf,
  formatDate,
  formatMonthDay
} from '../storageAnalysis/format'

const PRICE_FIELD_LABELS = {
  mid: 'punto medio (min+max)/2',
  low: 'prezzo minimo',
  high: 'prezzo massimo'
}

const REASONS = {
  tp: 'take profit',
  sl: 'stop loss',
  deadline: 'data limite',
  open: 'in corso'
}

const priceFormat = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 })
const signedFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero'
})

@Component({
  components: { PaneHeader, StorageTermsForm },
  name: 'Strategy'
})
export default class Strategy extends Mixins(PaneMixin) {
  loading = false
  error: string = null
  editing = false
  points: [string, number | null, number | null][] = null
  formatDate = formatDate
  fmtMonthDay = formatMonthDay
  fmt = (value: number) => priceFormat.format(value)
  signed = (value: number) => signedFormat.format(value)

  get market(): string {
    return (this.pane.markets || []).find(isAgriMarket) || null
  }

  get settings() {
    return this.$store.state[this.paneId]
  }

  get terms(): StorageTerms {
    const all = this.$store.state.settings.storageTerms || {}
    return (this.market && all[this.market]) || null
  }

  get costUnit() {
    return costUnitOf(this.$store.getters['agri/getUnit'](this.market)) || ''
  }

  get borsaMeta() {
    const borsa = this.market && this.market.split(':')[0].toLowerCase()
    const meta = borsa && this.$store.state.agri.meta[borsa]

    return meta ? meta.meta : null
  }

  get generatedAt() {
    return this.borsaMeta && this.borsaMeta.generated_at
  }

  get valid() {
    const cost = this.settings.productionCost

    return typeof cost === 'number' && isFinite(cost) && cost > 0
  }

  get params(): StrategyParams {
    const s = this.settings

    return {
      productionCost: s.productionCost,
      takeProfit: s.takeProfit,
      takeProfitUnit: s.takeProfitUnit,
      stopLoss: s.stopLoss,
      stopLossUnit: s.stopLossUnit
    }
  }

  get simulation() {
    if (!this.points || !this.terms || !this.valid) {
      return null
    }

    try {
      const analysis = computeStorage(
        this.points,
        this.terms,
        this.settings.priceField,
        this.borsaMeta && this.borsaMeta.last_date
      )

      return analysis.campaigns.length
        ? simulateStrategy(analysis, this.params)
        : null
    } catch (error) {
      this.$nextTick(() => (this.error = error.message))
      return null
    }
  }

  get methodNote() {
    return (
      `Prezzo: ${PRICE_FIELD_LABELS[this.settings.priceField]}. ` +
      'Per ogni campagna si scorrono le quotazioni dalla consegna alla data limite e si vende alla prima ' +
      'in cui il netto (prezzo − stoccaggio pagato) raggiunge il take profit o scende allo stop loss, ' +
      'entrambi rispetto al costo di produzione; se scattano insieme vale lo stop loss. ' +
      'Altrimenti si vende all’ultima quotazione prima della data limite. ' +
      'Si valuta solo il prezzo settimanale (niente dati intraday): si vende alla quotazione, non alla soglia. ' +
      'Le settimane non quotate non sono giorni di vendita. Margine = netto − costo di produzione. ' +
      '"vs consegna" = netto − prezzo alla consegna; "vs migliore" = netto − miglior netto della campagna (a posteriori). ' +
      `Statistiche solo sulle campagne complete e con la prima quotazione entro ${LATE_DELIVERY_DAYS} giorni dalla consegna. ` +
      'Non considera interessi, cali peso o trasporto. ' +
      'I risultati passati non garantiscono quelli futuri: poche campagne, campione piccolo.'
    )
  }

  get levelsText() {
    const l = strategyLevels(this.params)
    const unit = this.costUnit

    return (
      `Vendita se netto ≥ ${l.takeProfit === null ? '— (nessun take profit)' : this.fmt(l.takeProfit) + ' ' + unit}` +
      ` oppure ≤ ${l.stopLoss === null ? '— (nessuno stop loss)' : this.fmt(l.stopLoss) + ' ' + unit}` +
      `; altrimenti alla data limite.`
    )
  }

  get summary(): string[] {
    const { summary: s } = this.simulation
    const unit = this.costUnit

    if (!s.n) {
      return ['Nessuna campagna completa nei dati: niente statistiche.']
    }

    return [
      `Su <strong>${s.n}</strong> campagne complete: take profit ${s.reasons.tp}, stop loss ${s.reasons.sl}, data limite ${s.reasons.deadline}. ` +
        `Margine sul costo: medio <strong class="${this.signClass(s.marginMean)}">${this.signed(s.marginMean)}</strong>, ` +
        `mediano ${this.signed(s.marginMedian)}, peggiore ${this.signed(s.marginWorst)} ${unit}; in perdita in ${s.lossCount}.`,
      `Rispetto a vendere alla consegna: medio <strong class="${this.signClass(s.vsDeliveryMean)}">${this.signed(s.vsDeliveryMean)}</strong>, ` +
        `mediano ${this.signed(s.vsDeliveryMedian)} ${unit}; meglio in ${s.beatDelivery} su ${s.n}.` +
        (s.n < 5
          ? ' <span class="-warning">(storico insufficiente)</span>'
          : '')
    ]
  }

  reasonLabel(reason: string) {
    return REASONS[reason]
  }

  statusLabel(r: StrategyResult) {
    return r.campaign.status === 'ongoing'
      ? 'in corso'
      : r.campaign.status === 'truncated'
        ? 'dati incompleti'
        : r.campaign.status === 'late'
          ? 'consegna tardiva'
          : ''
  }

  signClass(value: number) {
    return value > 0 ? '-up' : value < 0 ? '-down' : ''
  }

  setParam(key: string, value: any) {
    this.$store.commit(this.paneId + '/SET_PARAM', { key, value })
  }

  setNumber(key: string, event: Event) {
    const raw = (event.target as HTMLInputElement).value
    const value = raw === '' ? null : Number(raw)

    this.setParam(
      key,
      value !== null && isFinite(value) && value >= 0 ? value : null
    )
  }

  @Watch('market', { immediate: true })
  @Watch('generatedAt')
  async loadSeries() {
    this.error = null
    this.points = null
    this.editing = false

    if (!this.market) {
      return
    }

    const market = this.market
    this.loading = true

    try {
      const series = await this.$store.dispatch('agri/fetchSeries', market)

      if (market === this.market) {
        this.points = series.points
      }
    } catch (error) {
      this.error = `Serie non disponibile (${error.message})`
    } finally {
      this.loading = false
    }
  }
}
</script>

<style lang="scss" scoped>
.pane-strategy {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-size: 12px;

  .-up,
  ::v-deep .-up {
    color: var(--theme-buy-base);
  }

  .-down,
  ::v-deep .-down,
  ::v-deep .-warning {
    color: var(--theme-sell-base);
  }

  &__info {
    opacity: 0.6;
    margin: auto 0.25rem;
    cursor: help;
  }

  &__message {
    margin: auto;
    padding: 1rem;
    text-align: center;
    color: var(--theme-color-o75);

    &.-error {
      color: var(--theme-sell-base);
    }
  }

  &__form {
    overflow: auto;
  }

  &__params {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.5rem;
    padding: 0.35rem 0.5rem 0;

    label {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;

      > span:first-child {
        font-size: 11px;
        color: var(--theme-color-o75);
      }

      input {
        width: 7rem;
      }
    }
  }

  &__pair {
    display: flex;
    gap: 0.25rem;

    select {
      width: auto;
    }
  }

  &__terms,
  &__levels {
    padding: 0.25rem 0.5rem 0;
    color: var(--theme-color-o75);
  }

  &__summary {
    padding: 0.35rem 0.5rem;
    line-height: 1.4;
  }

  &__table {
    flex: 1 1 0;
    min-height: 60px;
    overflow: auto;
    border-top: 1px solid var(--theme-color-o10);

    table {
      width: 100%;
      border-collapse: collapse;
      font-family: $font-monospace;
      font-size: 11px;
    }

    th,
    td {
      padding: 0.15rem 0.4rem;
      text-align: left;
      white-space: nowrap;
      font-weight: normal;
    }

    thead th {
      position: sticky;
      top: 0;
      background-color: var(--theme-background-base);
      color: var(--theme-color-o50);
    }

    tbody tr:hover {
      background-color: var(--theme-color-o10);
    }

    tr.-ongoing th {
      color: var(--theme-buy-base);
    }

    tr.-truncated {
      opacity: 0.5;
    }
  }
}
</style>
