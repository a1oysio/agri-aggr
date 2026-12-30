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
              :checked="settings.showValues"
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
      v-else-if="!returns || !returns.rows.length"
      class="pane-monthly-returns__message"
    >
      Nessuna rilevazione quotata per {{ market }}.
    </div>
    <template v-else>
      <div class="pane-monthly-returns__scroll hide-scrollbar">
        <table
          class="pane-monthly-returns__table"
          :class="settings.startMonth && '-seasons'"
        >
          <thead>
            <tr>
              <th></th>
              <th v-for="month of returns.order" :key="month">
                {{ months[month - 1] }}
              </th>
              <th v-if="settings.showTotal" class="-total">Totale</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row of returns.rows" :key="row.year">
              <th>{{ row.label }}</th>
              <td
                v-for="month of returns.order"
                :key="month"
                :style="cellStyle(row.cells[month])"
                :class="cellClass(row.cells[month])"
                v-tippy="{ placement: 'top', delay: [200, 0] }"
                :title="cellTitle(row, month)"
              >
                <span v-if="settings.showValues">{{
                  cellText(row.cells[month])
                }}</span>
              </td>
              <td
                v-if="settings.showTotal"
                class="-total"
                v-tippy="{ placement: 'top', delay: [200, 0] }"
                :title="totalTitle(row)"
              >
                {{ row.total === null ? '' : formatPercent(row.total)
                }}{{ row.open && row.total !== null ? '*' : '' }}
              </td>
            </tr>
          </tbody>
          <tfoot v-if="summaryRows.length">
            <tr v-for="summary of summaryRows" :key="summary.label">
              <th>{{ summary.label }}</th>
              <td
                v-for="(cell, index) of summary.cells"
                :key="index"
                :class="index === 12 && '-total'"
                v-tippy="{ placement: 'top', delay: [200, 0] }"
                :title="cell.title"
              >
                {{ cell.text }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <label class="pane-monthly-returns__bar">
        Inizio campagna
        <select
          class="form-control"
          :value="settings.startMonth"
          @change="
            $store.commit(paneId + '/SET_START_MONTH', +$event.target.value)
          "
        >
          <option
            v-for="(label, index) of monthsFull"
            :key="index"
            :value="index"
          >
            {{ label }}
          </option>
        </select>
      </label>
    </template>
  </div>
</template>

<script lang="ts">
import { Component, Mixins, Watch } from 'vue-property-decorator'

import PaneMixin from '@/mixins/paneMixin'
import PaneHeader from '../panes/PaneHeader.vue'
import {
  MonthlyReturnCell,
  MonthlyReturnRow,
  MonthlyStats,
  MonthlyReturns as MonthlyReturnsData,
  computeMonthlyReturns
} from '@/utils/agriAnalysis'
import { colorCap, heatStyle } from '@/utils/heatColors'
import { isAgriMarket } from '@/services/productsService'
import {
  MONTHS,
  MONTHS_FULL,
  SEASONAL_MIN_SEASONS
} from '../seasonality/constants'
import { METHOD_NOTES } from './constants'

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
  monthsFull = MONTHS_FULL
  loading = false
  error: string = null
  points: [string, number | null, number | null][] = null

  $refs!: {
    paneHeader: PaneHeader
  }

  get market(): string {
    return (this.pane.markets || []).find(isAgriMarket) || null
  }

  get settings() {
    return this.$store.state[this.paneId]
  }

  get meta() {
    const borsa = this.market && this.market.split(':')[0].toLowerCase()
    const meta = borsa && this.$store.state.agri.meta[borsa]

    return meta ? meta.meta : null
  }

  get generatedAt() {
    return this.meta ? this.meta.generated_at : null
  }

  get returns(): MonthlyReturnsData {
    if (!this.points) {
      return null
    }

    return computeMonthlyReturns(this.points, {
      field: this.settings.priceField,
      method: this.settings.method,
      startMonth: this.settings.startMonth,
      lastBulletin: this.meta ? this.meta.last_date : null
    })
  }

  get cap(): number {
    return colorCap(
      this.returns.rows.flatMap(row =>
        Object.values(row.cells).map(cell => cell.pct)
      ),
      this.settings.capMode,
      this.settings.capManual
    )
  }

  get summaryRows() {
    const rows: [string, string, (stats: MonthlyStats) => string][] = [
      ['showMean', 'Media', stats => percentFormat.format(stats.mean)],
      ['showMedian', 'Mediana', stats => percentFormat.format(stats.median)],
      [
        'showUp',
        '% rialzi',
        stats => Math.round((stats.up / stats.n) * 100) + '%'
      ]
    ]
    const all = this.returns.order.map(month => this.returns.stats[month])

    if (this.settings.showTotal) {
      all.push(this.returns.totalStats)
    }

    return rows
      .filter(([prop]) => this.settings[prop])
      .map(([, label, format]) => ({
        label,
        cells: all.map(stats => {
          const n = stats ? stats.n : 0

          return n < SEASONAL_MIN_SEASONS
            ? { text: '', title: `Storico insufficiente (${n} anni)` }
            : {
                text: format(stats),
                title: `${label} su ${n} anni: ${stats.up} in rialzo su ${n}`
              }
        })
      }))
  }

  get methodNote() {
    return (
      METHOD_NOTES[this.settings.method] +
      ` Prezzo: ${PRICE_FIELD_LABELS[this.settings.priceField]}. ` +
      'Le settimane non quotate sono saltate, mai riempite. ' +
      'Totale = ultima contro prima quotazione della riga: non è la somma dei mesi; * = riga in corso. ' +
      `Media, mediana e % di rialzi: almeno ${SEASONAL_MIN_SEASONS} anni, periodo in corso escluso.`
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
    return cell ? heatStyle(cell.pct, this.cap, this.settings) : null
  }

  formatPercent(value: number) {
    return percentFormat.format(value)
  }

  cellTitle(row: MonthlyReturnRow, month: number) {
    const cell = row.cells[month]
    const year = row.year + (month > this.settings.startMonth ? 0 : 1)
    const label = `${MONTHS_FULL[month - 1]} ${year}`

    if (!cell) {
      return `${label}: nessuna rilevazione quotata`
    }

    const average = this.settings.method === 'average'
    const value = average
      ? `media ${priceFormat.format(cell.mean)}`
      : `${formatDate(cell.last.date)}: ${priceFormat.format(cell.last.value)}`
    const count =
      (cell.n === 1 ? '1 rilevazione' : `${cell.n} rilevazioni`) +
      (cell.open ? ', mese in corso' : '')

    if (cell.pct === null) {
      return (
        `${label}: nessun confronto, ` +
        (this.settings.method === 'firstLast'
          ? 'una sola rilevazione'
          : 'mese precedente non quotato') +
        ` (${value}; ${count})`
      )
    }

    const base = average
      ? `media ${priceFormat.format(cell.base.value)} del mese precedente`
      : `${formatDate(cell.base.date)}: ${priceFormat.format(cell.base.value)}`

    return `${label}: ${percentFormat.format(cell.pct)}% — da ${base} a ${value} (${count})`
  }

  totalTitle(row: MonthlyReturnRow) {
    if (row.total === null) {
      return `${row.label}: una sola rilevazione, nessun confronto`
    }

    return (
      `${row.label}${row.open ? ' (in corso)' : ''}: ${percentFormat.format(row.total)}% — ` +
      `da ${formatDate(row.first.date)}: ${priceFormat.format(row.first.value)} ` +
      `a ${formatDate(row.last.date)}: ${priceFormat.format(row.last.value)}`
    )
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

  &__bar {
    padding: 0.25rem 0.5rem;
    font-size: 12px;
    color: var(--theme-color-o75);

    select {
      padding: 0.1rem 0.25rem;
      font-size: 11px;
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
    // narrow pane: scroll sideways, never cut a number
    min-width: 50em;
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

    thead th:first-child {
      width: 5em;
    }

    &.-seasons thead th:first-child {
      width: 5.5em;
    }

    tbody th,
    tfoot th {
      position: sticky;
      left: 0;
      background-color: var(--theme-background-base);
      text-align: right;
    }

    tfoot td {
      color: var(--theme-color-o75);
    }

    tfoot tr:first-child > * {
      border-top: 1px solid var(--theme-color-o20);
    }

    .-total {
      border-left: 1px solid var(--theme-color-o20);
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
