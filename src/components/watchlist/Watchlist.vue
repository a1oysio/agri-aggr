<template>
  <div class="pane-watchlist">
    <pane-header
      ref="paneHeader"
      :paneId="paneId"
      :settings="() => import('@/components/watchlist/WatchlistDialog.vue')"
    >
      <template v-slot:menu>
        <button type="button" class="dropdown-item" @click="refresh">
          <i class="icon-refresh"></i>
          <span>Aggiorna</span>
        </button>
        <div class="dropdown-divider"></div>
      </template>
    </pane-header>

    <div v-if="!markets.length" class="pane-watchlist__message">
      Aggiungi i prodotti con la lente in alto a destra.
    </div>
    <div v-else-if="error" class="pane-watchlist__message -error">
      {{ error }}
      <button class="btn -text -small" @click="refresh">Riprova</button>
    </div>
    <div v-else class="pane-watchlist__scroll hide-scrollbar">
      <table class="pane-watchlist__table">
        <thead>
          <tr>
            <th
              v-for="column of columns"
              :key="column.id"
              :class="[
                column.className,
                sortBy === column.id && (sortDesc ? '-desc' : '-asc')
              ]"
              @click="
                column.id !== 'unit' &&
                  $store.commit(paneId + '/SET_SORT', column.id)
              "
            >
              {{ column.label }}
            </th>
            <th class="pane-watchlist__remove"></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row of rows"
            :key="row.market"
            :class="[
              row.stale && '-stale',
              !row.change && '-unquoted',
              row.band && '-band -fx-' + row.band.effect
            ]"
            :style="row.band && { '--band-color': row.bandColor }"
          >
            <td class="pane-watchlist__name" :title="row.title" v-tippy>
              <div>
                <code v-if="showBorsa" class="pane-watchlist__borsa">{{
                  row.borsaShort
                }}</code>
                {{ row.name }}
              </div>
              <small v-if="showCategory" class="text-muted">
                {{ row.category }}
              </small>
            </td>
            <td class="-number">{{ row.priceText }}</td>
            <td v-if="optional.unit">
              <span class="text-muted">{{ row.unit }}</span>
            </td>
            <td class="-number" :class="row.direction">{{ row.absText }}</td>
            <td class="-number" :class="row.direction">{{ row.pctText }}</td>
            <td
              v-for="lag of row.lags"
              :key="lag.id"
              class="-number"
              :class="lag.direction"
              :title="lag.title"
              v-tippy
            >
              {{ lag.text }}
            </td>
            <td v-if="optional.date" class="-number">{{ row.dateText }}</td>
            <td class="pane-watchlist__remove">
              <button
                class="btn -text -small"
                title="Rimuovi dalla watchlist"
                v-tippy
                @click="removeMarket(row.market)"
              >
                <i class="icon-cross"></i>
              </button>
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
  ChangeBand,
  LagChange,
  QuoteChange,
  RawPoint,
  computeLagChanges,
  computeQuoteChange,
  pickBand
} from '@/utils/agriAnalysis'
import { isAgriMarket } from '@/services/productsService'
import { AgriLatest } from '@/store/agri'

// a product whose last quotation is older than this is shown dimmed
const STALE_DAYS = 21

// optional columns: weeks compared
const LAGS = { w4: 4, w52: 52 }

const PRICE_FIELD_LABELS = {
  mid: 'punto medio (min+max)/2, calcolato',
  low: 'prezzo minimo pubblicato',
  high: 'prezzo massimo pubblicato'
}

const priceFormat = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3
})

const absFormat = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
  signDisplay: 'exceptZero'
})

const pctFormat = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero'
})

function escapeHtml(text: string) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function formatDate(date: string) {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

interface WatchlistRow {
  market: string
  order: number
  name: string
  category: string
  borsaShort: string
  change: QuoteChange | null
  stale: boolean
  direction: string
  priceText: string
  absText: string
  pctText: string
  title: string
  unit: string
  dateText: string
  lags: {
    id: string
    pct: number | null
    direction: string
    text: string
    title: string
  }[]
  band: ChangeBand | null
  bandColor: string
}

@Component({
  components: { PaneHeader },
  name: 'Watchlist'
})
export default class Watchlist extends Mixins(PaneMixin) {
  latest: AgriLatest = {}
  recent: { [market: string]: RawPoint[] } = {}
  error: string = null

  $refs!: {
    paneHeader: PaneHeader
  }

  get optional() {
    return this.$store.state[this.paneId].columns
  }

  get columns() {
    return [
      { id: 'name', label: 'Prodotto', className: '' },
      { id: 'price', label: 'Ultimo', className: '-number' },
      { id: 'unit', label: 'Unità', className: '' },
      { id: 'abs', label: 'Var.', className: '-number' },
      { id: 'pct', label: 'Var. %', className: '-number' },
      { id: 'w4', label: '4 sett. %', className: '-number' },
      { id: 'w52', label: '52 sett. %', className: '-number' },
      { id: 'date', label: 'Data', className: '-number' }
    ].filter(column => this.optional[column.id] !== false)
  }

  get lagIds(): string[] {
    return Object.keys(LAGS).filter(id => this.optional[id])
  }

  get markets(): string[] {
    return (this.pane.markets || []).filter(isAgriMarket)
  }

  get priceField() {
    return this.$store.state[this.paneId].priceField
  }

  get sortBy() {
    return this.$store.state[this.paneId].sortBy
  }

  get sortDesc() {
    return this.$store.state[this.paneId].sortDesc
  }

  get showCategory() {
    return this.$store.state[this.paneId].showCategory
  }

  get showBorsa() {
    return this.$store.state[this.paneId].showBorsa
  }

  get bands(): ChangeBand[] {
    const state = this.$store.state[this.paneId]
    return state.animateRows ? state.bands : []
  }

  get generatedAt() {
    return Object.values(this.$store.state.agri.meta)
      .map((meta: any) => meta.meta.generated_at)
      .join(',')
  }

  get rows(): WatchlistRow[] {
    const staleLimit = new Date(Date.now() - STALE_DAYS * 86400000)
      .toISOString()
      .slice(0, 10)

    const rows = this.markets.map((market, order) => {
      const product = this.$store.state.agri.products[market]
      const data = this.latest[market]
      const change = data
        ? computeQuoteChange(data.last, data.previous, this.priceField)
        : null
      const borsa = market.split(':')[0]

      const row: WatchlistRow = {
        market,
        order,
        name: product ? product.name : market,
        category: product ? product.category : '',
        borsaShort:
          (this.$store.state.agri.meta[borsa.toLowerCase()] &&
            this.$store.state.agri.meta[borsa.toLowerCase()].meta
              .exchange_code) ||
          borsa,
        change,
        stale: !!change && change.last.date < staleLimit,
        direction: '',
        priceText: '—',
        absText: '',
        pctText: '',
        title: '',
        unit: product ? product.unit : '',
        dateText: change ? formatDate(change.last.date) : '',
        lags: this.lagCells(market),
        band: null,
        bandColor: ''
      }

      if (change) {
        row.priceText = priceFormat.format(change.last.value)

        if (change.abs !== null) {
          row.absText = absFormat.format(change.abs)
          row.direction = change.abs > 0 ? '-up' : change.abs < 0 ? '-down' : ''
        }

        if (change.pct !== null) {
          row.pctText = pctFormat.format(change.pct) + '%'
        }

        // no background on products not quoted recently (old news)
        row.band = row.stale ? null : pickBand(change.pct, this.bands)

        if (row.band) {
          row.bandColor = change.pct > 0 ? row.band.upColor : row.band.downColor
        }
      }

      row.title = this.rowTitle(market, product, change)

      return row
    })

    if (this.sortBy === 'order') {
      return rows
    }

    const value = (row: WatchlistRow) => {
      if (this.sortBy === 'name') {
        return row.name.toLowerCase()
      }

      if (!row.change) {
        return null
      }

      if (this.sortBy === 'date') {
        return row.change.last.date
      }

      const lag = row.lags.find(({ id }) => id === this.sortBy)

      if (lag) {
        return lag.pct
      }

      return this.sortBy === 'price'
        ? row.change.last.value
        : this.sortBy === 'abs'
          ? row.change.abs
          : row.change.pct
    }

    return rows.sort((a, b) => {
      const va = value(a)
      const vb = value(b)

      // rows without a value always last
      if (va === null || vb === null) {
        return va === null ? (vb === null ? 0 : 1) : -1
      }

      const cmp =
        typeof va === 'string'
          ? va.localeCompare(vb as string, 'it')
          : (va as number) - (vb as number)

      return this.sortDesc ? -cmp : cmp
    })
  }

  lagCells(market: string): WatchlistRow['lags'] {
    const ids = this.lagIds
    const data =
      ids.length && this.recent[market]
        ? computeLagChanges(
            this.recent[market],
            this.priceField,
            ids.map(id => LAGS[id])
          )
        : null

    return ids.map((id, index) => {
      const change: LagChange = data ? data.changes[index] : null
      const pct = change ? change.pct : null

      return {
        id,
        pct,
        direction: pct > 0 ? '-up' : pct < 0 ? '-down' : '',
        text: pct === null ? '' : pctFormat.format(pct) + '%',
        title: !change
          ? ''
          : change.reference
            ? `Da ${formatDate(change.reference.date)}: ${priceFormat.format(change.reference.value)}`
            : `Settimana del ${formatDate(change.weekOf)} non quotata: nessun confronto`
      }
    })
  }

  rowTitle(market: string, product, change: QuoteChange | null) {
    const lines = [market]

    if (product) {
      lines.push(product.category_path)
    }

    if (!change) {
      lines.push('Nessuna quotazione')
      return lines.map(escapeHtml).join('<br>')
    }

    lines.push(
      `Ultima quotazione ${formatDate(change.last.date)}: ${priceFormat.format(
        change.last.value
      )}`
    )

    if (change.previous) {
      lines.push(
        `Precedente ${formatDate(change.previous.date)}: ${priceFormat.format(
          change.previous.value
        )}`
      )
    } else {
      lines.push('Nessuna quotazione precedente')
    }

    lines.push(`Prezzo: ${PRICE_FIELD_LABELS[this.priceField]}`)

    return lines.map(escapeHtml).join('<br>')
  }

  @Watch('markets', { immediate: true })
  @Watch('generatedAt')
  async refresh() {
    this.error = null

    const markets = this.markets.slice()

    if (!markets.length) {
      this.latest = {}
      this.recent = {}
      return
    }

    try {
      const [latest, recent] = await Promise.all([
        this.$store.dispatch('agri/fetchLatest', markets),
        this.$store.dispatch('agri/fetchRecent', {
          markets,
          weeks: LAGS.w52 + 1
        })
      ])

      if (markets.join() === this.markets.join()) {
        this.latest = latest
        this.recent = Object.freeze(recent)
      }
    } catch (error) {
      this.error = `Quotazioni non disponibili (${error.message})`
    }
  }

  removeMarket(market: string) {
    this.$store.dispatch('panes/setMarketsForPane', {
      id: this.paneId,
      markets: this.pane.markets.filter(m => m !== market)
    })
  }
}
</script>

<style lang="scss">
@keyframes band-pulse {
  0%,
  100% {
    opacity: 0.35;
  }
  50% {
    opacity: 1;
  }
}

@keyframes band-wave {
  from {
    background-position: 0 0;
  }
  to {
    background-position: 50vw 0;
  }
}

@keyframes band-shimmer {
  from {
    background-position: 0 0;
  }
  to {
    background-position: 50vw 0;
  }
}

@keyframes band-flash {
  from {
    opacity: 1;
  }
  to {
    opacity: 0.25;
  }
}

// keep the colors, drop the motion
#app.-no-animations .pane-watchlist tr.-band td:before {
  animation: none !important;
}

@media (prefers-reduced-motion: reduce) {
  .pane-watchlist tr.-band td:before {
    animation: none !important;
  }
}
</style>

<style lang="scss" scoped>
.pane-watchlist {
  display: flex;
  flex-direction: column;
  height: 100%;
  container-type: inline-size;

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
    border-collapse: collapse;
    font-size: clamp(11px, 2.4cqw, 14px);

    th {
      position: sticky;
      top: 0;
      z-index: 1;
      background-color: var(--theme-background-base);
      font-weight: normal;
      color: var(--theme-color-o75);
      text-align: left;
      padding: 0.25em 0.5em;
      cursor: pointer;
      user-select: none;
      white-space: nowrap;

      &.-asc:after {
        content: ' ▲';
        font-size: 0.7em;
      }

      &.-desc:after {
        content: ' ▼';
        font-size: 0.7em;
      }
    }

    td {
      padding: 0.3em 0.5em;
      border-top: 1px solid var(--theme-background-150);
      vertical-align: middle;
    }

    .-number {
      text-align: right;
      font-family: $font-monospace;
      white-space: nowrap;
    }

    td.-up {
      color: var(--theme-buy-base);
    }

    td.-down {
      color: var(--theme-sell-base);
    }

    // the background already tells the direction (and the sign is in the
    // text): green on green would be unreadable
    tr.-band td.-up,
    tr.-band td.-down {
      color: var(--theme-color-base);
    }

    tr.-stale td,
    tr.-unquoted td {
      opacity: 0.5;
    }

    // band background behind the text: one layer per cell (a pseudo element
    // on <tr> becomes an extra table cell). Wave / shimmer use a fixed
    // attachment so the gradient runs continuous across the cells.
    tr.-band td {
      position: relative;
      z-index: 0;

      &:before {
        content: '';
        position: absolute;
        inset: 0;
        z-index: -1;
        pointer-events: none;
        background-color: var(--band-color);
      }
    }

    tr.-fx-pulse td:before {
      animation: band-pulse 2s ease-in-out infinite;
    }

    tr.-fx-wave td:before {
      background-color: transparent;
      background-image: linear-gradient(
        90deg,
        var(--band-color) 0%,
        transparent 50%,
        var(--band-color) 100%
      );
      background-attachment: fixed;
      background-size: 50vw 100%;
      animation: band-wave 3s linear infinite;
    }

    tr.-fx-shimmer td:before {
      background-image: linear-gradient(
        110deg,
        transparent 40%,
        rgba(255, 255, 255, 0.25) 50%,
        transparent 60%
      );
      background-attachment: fixed;
      background-size: 50vw 100%;
      animation: band-shimmer 2.5s linear infinite;
    }

    tr.-fx-flash td:before {
      animation: band-flash 0.8s steps(2, jump-none) infinite;
    }

    tbody tr:hover {
      background-color: var(--theme-background-100);

      .pane-watchlist__remove button {
        visibility: visible;
      }
    }
  }

  &__name {
    small {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 40cqw;
    }
  }

  &__borsa {
    font-size: 0.8em;
    opacity: 0.7;
    margin-right: 0.25em;
  }

  &__remove {
    width: 1.5em;
    padding: 0 !important;

    button {
      visibility: hidden;
    }
  }
}
</style>
