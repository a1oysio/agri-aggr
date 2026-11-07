<template>
  <div class="pane-market-map">
    <pane-header
      ref="paneHeader"
      :paneId="paneId"
      :showSearch="false"
      :settings="() => import('@/components/marketMap/MarketMapDialog.vue')"
    >
      <template v-slot:menu>
        <div class="dropdown-item">
          <label class="checkbox-control -small" @click.stop>
            <input
              type="checkbox"
              class="form-control"
              :checked="settings.onlyLatest"
              @change="$store.commit(paneId + '/TOGGLE_ONLY_LATEST')"
            />
            <div></div>
            <span>Solo ultimo listino</span>
          </label>
        </div>
        <div class="dropdown-divider"></div>
      </template>
      <hr />
      <i
        class="icon-info pane-market-map__info"
        v-tippy
        :title="methodNote"
      ></i>
    </pane-header>

    <div v-if="borsa" class="pane-market-map__selectors">
      <select
        v-if="borse.length > 1"
        class="form-control"
        :value="borsa"
        @change="$store.commit(paneId + '/SET_BORSA', $event.target.value)"
      >
        <option v-for="item of borse" :key="item.id" :value="item.id">
          {{ item.label }}
        </option>
      </select>
      <select
        class="form-control"
        :value="group"
        @change="$store.commit(paneId + '/SET_GROUP', $event.target.value)"
      >
        <option v-for="item of groups" :key="item" :value="item">
          {{ item }}
        </option>
      </select>
    </div>

    <div v-if="!borsa" class="pane-market-map__message">
      Nessuna borsa attiva.
    </div>
    <div v-else-if="error" class="pane-market-map__message -error">
      {{ error }}
    </div>
    <div v-else-if="loading && !rows.length" class="pane-market-map__message">
      Caricamento…
    </div>
    <template v-else>
      <div class="pane-market-map__status">
        Listino del {{ latestDate ? formatDate(latestDate) : '—' }}
        <template v-if="issue">(bollettino n. {{ issue }})</template> ·
        {{ quotedCount }} prodotti quotati
        <template v-if="hiddenCount">
          · {{ hiddenCount }} non quotati nell’ultimo listino nascosti
        </template>
      </div>
      <div class="pane-market-map__scroll hide-scrollbar">
        <table class="pane-market-map__table">
          <thead>
            <tr>
              <th class="-name" @click="sort('name')">
                Prodotto<span v-html="sortIcon('name')"></span>
              </th>
              <th class="-price">Ultimo</th>
              <th class="-unit">Unità</th>
              <th
                v-for="lag of lags"
                :key="lag"
                class="-lag"
                @click="sort('w' + lag)"
              >
                {{ lag }} sett.<span v-html="sortIcon('w' + lag)"></span>
              </th>
            </tr>
          </thead>
          <tbody v-for="section of sections" :key="section.label">
            <tr class="pane-market-map__section">
              <th :colspan="3 + lags.length">{{ section.label }}</th>
            </tr>
            <tr
              v-for="row of section.rows"
              :key="row.product.market"
              :class="row.stale && '-stale'"
            >
              <td class="-name" v-tippy :title="productTitle(row)">
                {{ row.product.name }}
              </td>
              <td class="-price" v-tippy :title="lastTitle(row)">
                {{ row.data ? formatPrice(row.data.last.value) : '—' }}
              </td>
              <td class="-unit">{{ row.product.unit }}</td>
              <td
                v-for="(change, index) of rowChanges(row)"
                :key="index"
                class="-lag"
                :class="cellClass(change)"
                :style="cellStyle(change, index)"
                v-tippy="{ placement: 'top', delay: [200, 0] }"
                :title="cellTitle(row, change)"
              >
                {{ cellText(change) }}
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!sections.length" class="pane-market-map__message">
          Nessun prodotto da mostrare in questo comparto.
        </div>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { Component, Mixins, Watch } from 'vue-property-decorator'

import PaneMixin from '@/mixins/paneMixin'
import PaneHeader from '../panes/PaneHeader.vue'
import {
  LagChange,
  MAP_LAGS,
  ProductChanges,
  computeLagChanges,
  isoWeekOf
} from '@/utils/agriAnalysis'
import { AgriProduct } from '@/store/agri'
import { isExchangeLocked } from '@/store/exchanges'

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

const signedFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4,
  signDisplay: 'exceptZero'
})

const priceFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4
})

function formatDate(date: string) {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

function sameIsoWeek(a: string, b: string) {
  const wa = isoWeekOf(a)
  const wb = isoWeekOf(b)

  return wa.year === wb.year && wa.week === wb.week
}

interface MapRow {
  order: number
  product: AgriProduct
  section: string
  data: ProductChanges | null
  stale: boolean // not quoted in the latest bulletin
}

@Component({
  components: { PaneHeader },
  name: 'MarketMap'
})
export default class MarketMap extends Mixins(PaneMixin) {
  lags = MAP_LAGS
  loading = false
  error: string = null
  recent: { [market: string]: [string, number | null, number | null][] } = {}
  formatDate = formatDate

  $refs!: {
    paneHeader: PaneHeader
  }

  get settings() {
    return this.$store.state[this.paneId]
  }

  get borse() {
    return this.$store.getters['exchanges/getExchanges']
      .filter(
        id => !isExchangeLocked(id) && !this.$store.state.exchanges[id].disabled
      )
      .map(id => id.toLowerCase())
      .filter(id => this.$store.state.agri.meta[id])
      .map(id => ({ id, label: this.$store.state.agri.meta[id].exchange.name }))
  }

  get borsa(): string {
    const ids = this.borse.map(b => b.id)

    return ids.indexOf(this.settings.borsa) !== -1
      ? this.settings.borsa
      : ids[0] || null
  }

  get borsaProducts(): AgriProduct[] {
    const products = this.$store.state.agri.products

    return Object.keys(products)
      .map(market => products[market] as AgriProduct)
      .filter(product => product.borsa === this.borsa)
  }

  get groups(): string[] {
    return this.borsaProducts
      .map(product => product.group)
      .filter((group, index, all) => all.indexOf(group) === index)
      .sort((a, b) => a.localeCompare(b, 'it'))
  }

  get group(): string {
    return this.groups.indexOf(this.settings.group) !== -1
      ? this.settings.group
      : this.groups.find(g => /^CEREALI/.test(g)) || this.groups[0] || null
  }

  get groupProducts(): AgriProduct[] {
    return this.borsaProducts
      .filter(product => product.group === this.group)
      .sort(
        (a, b) =>
          a.category_path.localeCompare(b.category_path, 'it') ||
          +a.code - +b.code ||
          a.code.localeCompare(b.code)
      )
  }

  get meta() {
    return this.borsa ? this.$store.state.agri.meta[this.borsa] : null
  }

  get latestDate(): string {
    return this.meta ? this.meta.meta.last_date : null
  }

  get issue() {
    return this.meta ? this.meta.meta.last_issue_number : null
  }

  get generatedAt() {
    return this.meta ? this.meta.meta.generated_at : null
  }

  get allRows(): MapRow[] {
    return this.groupProducts.map((product, order) => {
      const points = this.recent[product.market]
      const data = points
        ? computeLagChanges(points, this.settings.priceField)
        : null

      return {
        order,
        product,
        section:
          product.category_path.split(' > ').slice(1).join(' › ') ||
          product.group,
        data,
        stale:
          !data ||
          !this.latestDate ||
          !sameIsoWeek(data.last.date, this.latestDate)
      }
    })
  }

  get rows(): MapRow[] {
    return this.settings.onlyLatest
      ? this.allRows.filter(row => !row.stale)
      : this.allRows
  }

  get quotedCount() {
    return this.allRows.filter(row => !row.stale).length
  }

  get hiddenCount() {
    return this.settings.onlyLatest ? this.allRows.length - this.rows.length : 0
  }

  get sections() {
    const sections: { label: string; rows: MapRow[] }[] = []
    const byLabel = {}

    for (const row of this.rows) {
      if (!byLabel[row.section]) {
        byLabel[row.section] = { label: row.section, rows: [] }
        sections.push(byLabel[row.section])
      }

      byLabel[row.section].rows.push(row)
    }

    const { sortBy, sortDesc } = this.settings
    const direction = sortDesc ? -1 : 1

    for (const section of sections) {
      section.rows.sort((a, b) => {
        if (sortBy === 'name') {
          return direction * a.product.name.localeCompare(b.product.name, 'it')
        }

        if (sortBy === 'order') {
          return direction * (a.order - b.order)
        }

        // missing changes always last
        const index = this.lags.indexOf(+sortBy.slice(1))
        const va = this.rowChanges(a)[index].pct
        const vb = this.rowChanges(b)[index].pct

        if (va === null && vb === null) {
          return a.order - b.order
        }

        if (va === null) {
          return 1
        }

        if (vb === null) {
          return -1
        }

        return direction * (va - vb)
      })
    }

    return sections
  }

  // max |%| per lag over visible rows (color scale)
  get maxAbs(): number[] {
    return this.lags.map((lag, index) =>
      this.rows.reduce((max, row) => {
        const pct = this.rowChanges(row)[index].pct
        return pct === null ? max : Math.max(max, Math.abs(pct))
      }, 0)
    )
  }

  get methodNote() {
    return (
      `Prezzo: ${PRICE_FIELD_LABELS[this.settings.priceField]}. ` +
      'Variazione % tra l’ultima quotazione di ogni prodotto e quella della settimana ISO ' +
      'esattamente 1, 4, 13 e 52 settimane prima; se quella settimana non è quotata la cella è vuota ' +
      '(nessuna settimana vicina al suo posto). Le % non dipendono dall’unità, ma i prezzi ' +
      'restano ciascuno nella sua unità e non vengono combinati. ' +
      'Colori in scala per colonna. Prodotti non quotati nell’ultimo listino: attenuati o nascosti.'
    )
  }

  rowChanges(row: MapRow): LagChange[] {
    if (row.data) {
      return row.data.changes
    }

    return this.lags.map(weeks => ({
      weeks,
      weekOf: null,
      reference: null,
      abs: null,
      pct: null
    }))
  }

  sort(column: string) {
    this.$store.commit(this.paneId + '/SET_SORT', column)
  }

  sortIcon(column: string) {
    if (this.settings.sortBy !== column) {
      return ''
    }

    return this.settings.sortDesc ? ' ▾' : ' ▴'
  }

  formatPrice(value: number) {
    return priceFormat.format(value)
  }

  cellText(change: LagChange) {
    return change.pct === null ? '' : percentFormat.format(change.pct)
  }

  cellClass(change: LagChange) {
    if (change.pct === null) {
      return '-empty'
    }

    return change.pct > 0 ? '-up' : change.pct < 0 ? '-down' : '-flat'
  }

  cellStyle(change: LagChange, index: number) {
    if (change.pct === null || change.pct === 0) {
      return null
    }

    let strength = 55

    if (this.settings.scaleColors && this.maxAbs[index]) {
      strength =
        15 + 70 * Math.min(1, Math.abs(change.pct) / this.maxAbs[index])
    }

    const color =
      change.pct > 0 ? 'var(--theme-buy-base)' : 'var(--theme-sell-base)'

    return {
      backgroundColor: `color-mix(in srgb, ${color} ${strength.toFixed(0)}%, transparent)`
    }
  }

  productTitle(row: MapRow) {
    return `${row.product.market} · ${row.product.category_path}`
  }

  lastTitle(row: MapRow) {
    if (!row.data) {
      return 'Mai quotato'
    }

    return (
      `Ultima quotazione ${formatDate(row.data.last.date)}` +
      (row.stale ? ' (non presente nell’ultimo listino)' : '')
    )
  }

  cellTitle(row: MapRow, change: LagChange) {
    if (!row.data) {
      return 'Mai quotato'
    }

    const last = `${formatDate(row.data.last.date)}: ${priceFormat.format(
      row.data.last.value
    )}`

    if (!change.reference) {
      return `${change.weeks} sett.: settimana del ${formatDate(
        change.weekOf
      )} non quotata — nessun confronto`
    }

    return (
      `${change.weeks} sett.: da ${formatDate(change.reference.date)}: ` +
      `${priceFormat.format(change.reference.value)} a ${last} ` +
      `(${signedFormat.format(change.abs)} ${row.product.unit}` +
      (change.pct === null ? ')' : `, ${percentFormat.format(change.pct)}%)`)
    )
  }

  @Watch('groupProducts', { immediate: true })
  @Watch('generatedAt')
  async loadRecent() {
    const markets = this.groupProducts.map(product => product.market)
    const key = markets.join(',')

    this.error = null

    if (!markets.length) {
      this.recent = {}
      return
    }

    this.loading = true

    try {
      const recent = await this.$store.dispatch('agri/fetchRecent', {
        markets,
        weeks: Math.max(...MAP_LAGS) + 1
      })

      if (key === this.groupProducts.map(p => p.market).join(',')) {
        this.recent = Object.freeze(recent)
      }
    } catch (error) {
      this.error = `Dati non disponibili (${error.message})`
    } finally {
      this.loading = false
    }
  }
}
</script>

<style lang="scss" scoped>
.pane-market-map {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-size: 12px;

  &__selectors {
    display: flex;
    gap: 0.25rem;
    align-items: center;
    min-width: 0;
    padding: 0.25rem 4.5rem 0 0.5rem;

    select {
      padding: 0.1rem 0.25rem;
      font-size: 11px;
      min-width: 0;
      max-width: 22rem;
    }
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

  &__status {
    padding: 0.25rem 0.5rem;
    color: var(--theme-color-o50);
    font-size: 11px;
  }

  &__scroll {
    flex-grow: 1;
    overflow: auto;
  }

  &__table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 1px;
    font-size: 11px;

    th {
      font-weight: normal;
      color: var(--theme-color-o75);
      padding: 0.15rem 0.35rem;
      white-space: nowrap;
      text-align: left;
    }

    thead th {
      position: sticky;
      top: 0;
      background-color: var(--theme-background-base);
      z-index: 1;
      cursor: pointer;
      user-select: none;
    }

    td {
      padding: 0.15rem 0.35rem;
      white-space: nowrap;
    }

    .-name {
      max-width: 22rem;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .-price,
    .-lag {
      text-align: right;
      font-family: $font-monospace;
    }

    .-unit {
      color: var(--theme-color-o50);
    }

    th.-lag,
    th.-price {
      text-align: right;
    }

    td.-lag {
      min-width: 4.5em;

      &.-flat {
        background-color: var(--theme-background-150);
      }
    }

    tr.-stale td {
      opacity: 0.45;
    }
  }

  &__section th {
    padding-top: 0.5rem;
    color: var(--theme-color-o50);
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.02em;
  }
}
</style>
