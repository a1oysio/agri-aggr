<template>
  <div class="pane-monthly-returns">
    <pane-header
      ref="paneHeader"
      :paneId="paneId"
      :settings="
        () => import('@/components/monthlyReturns/MonthlyReturnsDialog.vue')
      "
    >
      <template v-slot:menu>
        <div class="dropdown-item">
          <label class="checkbox-control -small" @click.stop>
            <input
              type="checkbox"
              class="form-control"
              :checked="showValues"
              @change="$store.commit(paneId + '/TOGGLE_SHOW_VALUES')"
            />
            <div></div>
            <span>Mostra valori</span>
          </label>
        </div>
        <div class="dropdown-divider"></div>
      </template>
      <i
        class="icon-info pane-monthly-returns__info"
        v-tippy
        :title="methodNote"
      ></i>
    </pane-header>

    <div v-if="!market" class="pane-monthly-returns__message">
      Scegli un prodotto con la lente in alto a destra.
    </div>
    <div v-else-if="error" class="pane-monthly-returns__message -error">
      {{ error }}
    </div>
    <div v-else-if="loading" class="pane-monthly-returns__message">
      Caricamento…
    </div>
    <div
      v-else-if="!returns || !returns.years.length"
      class="pane-monthly-returns__message"
    >
      Nessuna rilevazione quotata per {{ market }}.
    </div>
    <div v-else class="pane-monthly-returns__scroll hide-scrollbar">
      <table class="pane-monthly-returns__table">
        <thead>
          <tr>
            <th></th>
            <th v-for="(label, index) of months" :key="index">{{ label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="year of returns.years" :key="year">
            <th>{{ year }}</th>
            <td
              v-for="(label, index) of months"
              :key="index"
              :style="cellStyle(returns.cells[year][index + 1])"
              :class="cellClass(returns.cells[year][index + 1])"
              v-tippy="{ placement: 'top', delay: [200, 0] }"
              :title="cellTitle(returns.cells[year][index + 1], year, index)"
            >
              <span v-if="showValues">{{
                cellText(returns.cells[year][index + 1])
              }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Mixins, Watch } from 'vue-property-decorator'

import PaneMixin from '@/mixins/paneMixin'
import PaneHeader from '../panes/PaneHeader.vue'
import {
  MonthlyReturnCell,
  MonthlyReturns as MonthlyReturnsData,
  computeMonthlyReturns
} from '@/utils/agriAnalysis'
import { isAgriMarket } from '@/services/productsService'

const MONTHS = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic'
]

const MONTHS_FULL = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre'
]

const PRICE_FIELD_LABELS = {
  mid: 'punto medio (min+max)/2',
  low: 'prezzo minimo',
  high: 'prezzo massimo'
}

const percentFormat = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero'
})

const priceFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4
})

function formatDate(date: string) {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

@Component({
  components: { PaneHeader },
  name: 'MonthlyReturns'
})
export default class MonthlyReturns extends Mixins(PaneMixin) {
  months = MONTHS
  loading = false
  error: string = null
  points: [string, number | null, number | null][] = null

  $refs!: {
    paneHeader: PaneHeader
  }

  get market(): string {
    return (this.pane.markets || []).find(isAgriMarket) || null
  }

  get priceField() {
    return this.$store.state[this.paneId].priceField
  }

  get showValues() {
    return this.$store.state[this.paneId].showValues
  }

  get scaleColors() {
    return this.$store.state[this.paneId].scaleColors
  }

  get generatedAt() {
    const borsa = this.market && this.market.split(':')[0].toLowerCase()
    const meta = borsa && this.$store.state.agri.meta[borsa]

    return meta ? meta.meta.generated_at : null
  }

  get returns(): MonthlyReturnsData {
    if (!this.points) {
      return null
    }

    return computeMonthlyReturns(this.points, this.priceField)
  }

  get methodNote() {
    return (
      'Variazione % tra la prima e l’ultima rilevazione quotata di ogni mese ' +
      `(${PRICE_FIELD_LABELS[this.priceField]}). ` +
      'Le settimane non quotate sono saltate, mai riempite. ' +
      'Mesi con meno di 2 rilevazioni: cella vuota.'
    )
  }

  @Watch('market', { immediate: true })
  @Watch('generatedAt')
  async loadSeries() {
    this.error = null
    this.points = null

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

  cellText(cell: MonthlyReturnCell) {
    if (!cell || cell.pct === null) {
      return ''
    }

    return percentFormat.format(cell.pct)
  }

  cellClass(cell: MonthlyReturnCell) {
    if (!cell) {
      return '-empty'
    }

    if (cell.pct === null) {
      return '-single'
    }

    return cell.pct > 0 ? '-up' : cell.pct < 0 ? '-down' : '-flat'
  }

  cellStyle(cell: MonthlyReturnCell) {
    if (!cell || cell.pct === null || cell.pct === 0) {
      return null
    }

    let strength = 60

    if (this.scaleColors && this.returns.maxAbsPct) {
      // 20% .. 90% opacity, proportional to |%| (sign gives the color)
      strength =
        20 + 70 * Math.min(1, Math.abs(cell.pct) / this.returns.maxAbsPct)
    }

    const color =
      cell.pct > 0 ? 'var(--theme-buy-base)' : 'var(--theme-sell-base)'

    return {
      backgroundColor: `color-mix(in srgb, ${color} ${strength.toFixed(0)}%, transparent)`
    }
  }

  cellTitle(cell: MonthlyReturnCell, year: number, monthIndex: number) {
    const label = `${MONTHS_FULL[monthIndex]} ${year}`

    if (!cell) {
      return `${label}: nessuna rilevazione quotata`
    }

    const first = `${formatDate(cell.first.date)}: ${priceFormat.format(
      cell.first.value
    )}`

    if (cell.pct === null) {
      return `${label}: una sola rilevazione (${first})`
    }

    const last = `${formatDate(cell.last.date)}: ${priceFormat.format(
      cell.last.value
    )}`

    return `${label}: ${percentFormat.format(cell.pct)}% — da ${first} a ${last} (${cell.n} rilevazioni)`
  }
}
</script>

<style lang="scss" scoped>
.pane-monthly-returns {
  display: flex;
  flex-direction: column;
  height: 100%;
  container-type: inline-size;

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

  &__scroll {
    flex-grow: 1;
    overflow: auto;
  }

  &__table {
    width: 100%;
    height: 100%;
    border-collapse: separate;
    border-spacing: 1px;
    table-layout: fixed;
    font-family: $font-monospace;
    font-size: clamp(9px, 1.7cqw, 14px);

    th {
      font-weight: normal;
      color: var(--theme-color-o75);
      padding: 0.15em 0.25em;
      white-space: nowrap;
    }

    thead th {
      position: sticky;
      top: 0;
      background-color: var(--theme-background-base);
      z-index: 1;
    }

    tbody th {
      text-align: right;
      width: 3.5em;
    }

    td {
      text-align: center;
      padding: 0.15em 0;
      white-space: nowrap;
      overflow: hidden;
      cursor: default;

      &.-empty {
        background-color: transparent;
      }

      &.-single,
      &.-flat {
        background-color: var(--theme-background-150);
      }
    }
  }
}
</style>
