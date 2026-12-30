<template>
  <div class="pane-bulletin">
    <pane-header
      ref="paneHeader"
      :paneId="paneId"
      :showSearch="false"
      :settings="() => import('@/components/bulletin/BulletinDialog.vue')"
    >
      <hr />
      <i class="icon-info pane-bulletin__info" v-tippy :title="methodNote"></i>
    </pane-header>

    <div v-if="borsa" class="pane-bulletin__bar">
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
        v-if="groups.length > 1"
        class="form-control pane-bulletin__group"
        aria-label="Comparto"
        :value="group"
        @change="$store.commit(paneId + '/SET_GROUP', $event.target.value)"
      >
        <option value="">Tutti i comparti</option>
        <option v-for="item of groups" :key="item" :value="item">
          {{ item }}
        </option>
      </select>
      <button
        type="button"
        class="btn -text -small"
        :disabled="!bulletin || !bulletin.previous_week"
        v-tippy
        title="Bollettino precedente"
        @click="go(bulletin.previous_week)"
      >
        ◀
      </button>
      <span v-if="bulletin" class="pane-bulletin__title">
        Bollettino del {{ formatDates(bulletin.dates) }}
        <template v-if="isLatest && issue">(n. {{ issue }})</template>
        <span class="text-muted">
          vs
          {{
            bulletin.previous_week
              ? formatDates(bulletin.previous_dates)
              : 'nessun bollettino precedente'
          }}
        </span>
      </span>
      <button
        type="button"
        class="btn -text -small"
        :disabled="!bulletin || !bulletin.next_week"
        v-tippy
        title="Bollettino successivo"
        @click="go(bulletin.next_week)"
      >
        ▶
      </button>
      <button
        v-if="bulletin && !isLatest"
        type="button"
        class="btn -text -small"
        @click="go(null)"
      >
        ultimo
      </button>
    </div>

    <div v-if="!borsa" class="pane-bulletin__message">
      Nessuna borsa attiva.
    </div>
    <div v-else-if="error" class="pane-bulletin__message -error">
      {{ error }}
    </div>
    <div v-else-if="loading && !summary" class="pane-bulletin__message">
      Caricamento…
    </div>
    <div v-else-if="summary" class="pane-bulletin__body hide-scrollbar">
      <div v-if="fullSummary.identical" class="pane-bulletin__warning">
        Tutte le {{ fullSummary.unchanged.length }} quotazioni presenti in
        entrambi i bollettini hanno minimo e massimo identici al precedente.
        Potrebbe essere un bollettino provvisorio che la borsa ripubblicherà
        corretto: ricontrolla dopo il prossimo aggiornamento dei dati.
      </div>

      <div class="pane-bulletin__counts">
        <span>{{ quotedCount }} quotati</span>
        <span class="-up">▲ {{ rises.length }}</span>
        <span class="-down">▼ {{ falls.length }}</span>
        <span>= {{ summary.unchanged.length }} invariati</span>
        <span>{{ summary.back.length }} rientrati</span>
        <span>{{ summary.out.length }} non più quotati</span>
        <span v-if="revisions">{{ revisions.length }} revisioni</span>
      </div>

      <section v-for="list of changeLists" :key="list.title">
        <h3>
          {{ list.title }}
          <small class="text-muted"
            >{{ list.rows.length }}
            <template v-if="limit && list.rows.length > limit"
              >· primi {{ limit }}</template
            >
            <template v-if="list.hidden"
              >· {{ list.hidden }} sotto {{ settings.minPct }}%
              nascosti</template
            ></small
          >
        </h3>
        <table v-if="list.rows.length">
          <tr v-for="row of limited(list.rows)" :key="row.market">
            <td class="-name" v-tippy :title="productTitle(row.market)">
              {{ productName(row.market) }}
              <span class="text-muted">· {{ categoryOf(row.market) }}</span>
            </td>
            <td class="-num text-muted">
              {{ formatPrice(row.previous.value) }}
            </td>
            <td class="-num">{{ formatPrice(row.current.value) }}</td>
            <td class="-unit">{{ unitOf(row.market) }}</td>
            <td class="-num" :class="signClass(row.abs)">
              {{ formatSigned(row.abs) }}
            </td>
            <td class="-num" :class="signClass(row.abs)">
              {{ row.pct === null ? '' : formatPercent(row.pct) + '%' }}
            </td>
          </tr>
        </table>
        <p v-else class="text-muted">Nessuno.</p>
      </section>

      <section>
        <h3>
          Rientrati nel listino
          <small class="text-muted">{{ summary.back.length }}</small>
        </h3>
        <table v-if="summary.back.length">
          <tr v-for="row of summary.back" :key="row.market">
            <td class="-name" v-tippy :title="productTitle(row.market)">
              {{ productName(row.market) }}
              <span class="text-muted">· {{ categoryOf(row.market) }}</span>
            </td>
            <td class="-num">{{ formatPrice(row.current.value) }}</td>
            <td class="-unit">{{ unitOf(row.market) }}</td>
            <td class="text-muted" colspan="3">
              <template v-if="row.lastBefore">
                ultima quotazione {{ formatDate(row.lastBefore.date) }} ({{
                  formatPrice(row.lastBefore.value)
                }}), {{ row.weeksAway }} settimane fa
              </template>
              <template v-else>prima quotazione nei dati</template>
            </td>
          </tr>
        </table>
        <p v-else class="text-muted">Nessuno.</p>
      </section>

      <section>
        <h3>
          Non quotati in questo bollettino
          <small class="text-muted">{{ summary.out.length }}</small>
        </h3>
        <table v-if="summary.out.length">
          <tr v-for="row of summary.out" :key="row.market">
            <td class="-name" v-tippy :title="productTitle(row.market)">
              {{ productName(row.market) }}
              <span class="text-muted">· {{ categoryOf(row.market) }}</span>
            </td>
            <td class="-num text-muted">
              {{ formatPrice(row.previous.value) }}
            </td>
            <td class="-unit">{{ unitOf(row.market) }}</td>
            <td class="text-muted" colspan="3">
              quotato il {{ formatDate(row.previous.date) }}
            </td>
          </tr>
        </table>
        <p v-else class="text-muted">Nessuno.</p>
      </section>

      <section>
        <h3>
          Revisioni arrivate con questo bollettino
          <small v-if="revisions" class="text-muted">{{
            revisions.length
          }}</small>
        </h3>
        <p v-if="!hasRevisions" class="text-muted">
          Questa borsa non pubblica revisioni.
        </p>
        <p v-else-if="!isLatest" class="text-muted">
          Il numero di bollettino è noto solo per l’ultimo: per i precedenti le
          revisioni non si possono attribuire.
        </p>
        <table v-else-if="revisions && revisions.length">
          <tr v-for="(row, index) of revisions" :key="index">
            <td class="-name" v-tippy :title="productTitle(row.market)">
              {{ productName(row.market) }}
              <span class="text-muted">· {{ categoryOf(row.market) }}</span>
            </td>
            <td class="text-muted">{{ formatDate(row.date) }}</td>
            <td class="-num text-muted">
              {{ formatRange(row.low_old, row.high_old) }}
            </td>
            <td>→</td>
            <td class="-num">{{ formatRange(row.low_new, row.high_new) }}</td>
            <td class="-unit">{{ unitOf(row.market) }}</td>
          </tr>
        </table>
        <p v-else-if="revisions" class="text-muted">Nessuna.</p>
      </section>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Mixins, Watch } from 'vue-property-decorator'

import PaneMixin from '@/mixins/paneMixin'
import PaneHeader from '../panes/PaneHeader.vue'
import {
  BulletinChange,
  BulletinProduct,
  BulletinSummary,
  summarizeBulletin
} from '@/utils/agriAnalysis'
import { isExchangeLocked } from '@/store/exchanges'

interface BulletinResponse {
  borsa: string
  week: string
  dates: string[]
  previous_week: string | null
  previous_dates: string[]
  next_week: string | null
  products: BulletinProduct[]
}

interface Revision {
  detected_at: string
  issue: number
  date: string
  code: string
  market: string
  low_old: number | null
  high_old: number | null
  low_new: number | null
  high_new: number | null
}

const PRICE_FIELD_LABELS = {
  mid: 'punto medio (min+max)/2',
  low: 'prezzo minimo',
  high: 'prezzo massimo'
}

const priceFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4
})

const signedFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4,
  signDisplay: 'exceptZero'
})

const percentFormat = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero'
})

function formatDate(date: string) {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

@Component({
  components: { PaneHeader },
  name: 'Bulletin'
})
export default class Bulletin extends Mixins(PaneMixin) {
  loading = false
  error: string = null
  week: string = null // null = latest
  bulletin: BulletinResponse = null
  allRevisions: Revision[] = null
  formatDate = formatDate

  $refs!: {
    paneHeader: PaneHeader
  }

  get settings() {
    return this.$store.state[this.paneId]
  }

  get limit(): number {
    return this.settings.limit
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

  get meta() {
    return this.borsa ? this.$store.state.agri.meta[this.borsa] : null
  }

  get issue() {
    return this.meta ? this.meta.meta.last_issue_number : null
  }

  get hasRevisions() {
    return this.meta ? this.meta.has_revisions : false
  }

  get generatedAt() {
    return this.meta ? this.meta.meta.generated_at : null
  }

  get isLatest() {
    return !!this.bulletin && !this.bulletin.next_week
  }

  // first level of the category of the products in this bulletin
  get groups(): string[] {
    const products = this.bulletin ? this.bulletin.products : []

    return Array.from(new Set(products.map(p => this.groupOf(p.market))))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'it'))
  }

  get group(): string {
    return this.groups.indexOf(this.settings.group) !== -1
      ? this.settings.group
      : ''
  }

  get products(): BulletinProduct[] {
    return this.group
      ? this.bulletin.products.filter(
          p => this.groupOf(p.market) === this.group
        )
      : this.bulletin.products
  }

  // whole bulletin: "identical" makes sense only on all the products
  get fullSummary(): BulletinSummary {
    return this.bulletin
      ? summarizeBulletin(this.bulletin.products, this.settings.priceField)
      : null
  }

  get summary(): BulletinSummary {
    return this.bulletin && this.group
      ? summarizeBulletin(this.products, this.settings.priceField)
      : this.fullSummary
  }

  get rises(): BulletinChange[] {
    return this.summary.changed.filter(c => c.abs > 0)
  }

  get falls(): BulletinChange[] {
    return this.summary.changed.filter(c => c.abs < 0).reverse()
  }

  get changeLists() {
    return [
      { title: 'Rialzi', all: this.rises },
      { title: 'Ribassi', all: this.falls }
    ].map(({ title, all }) => {
      const rows = all.filter(
        row => row.pct === null || Math.abs(row.pct) >= this.settings.minPct
      )

      return { title, rows, hidden: all.length - rows.length }
    })
  }

  get quotedCount() {
    return this.products.filter(p => p.current).length
  }

  // revisions published with the latest bulletin (same issue number)
  get revisions(): Revision[] {
    if (!this.allRevisions || !this.isLatest || !this.issue) {
      return null
    }

    return this.allRevisions.filter(
      r =>
        r.issue === this.issue &&
        (!this.group || this.groupOf(r.market) === this.group)
    )
  }

  get methodNote() {
    return (
      `Prezzo: ${PRICE_FIELD_LABELS[this.settings.priceField]}. ` +
      'Un bollettino è la settimana ISO delle rilevazioni; il precedente è la settimana quotata prima ' +
      '(le settimane senza listino, es. Natale, sono saltate). Variazione = stesso prodotto nei due bollettini; ' +
      'rientrati = quotati ora ma non nel precedente; non più quotati = il contrario. ' +
      'Revisioni = righe di revisions.csv con il numero dell’ultimo bollettino. ' +
      'Ogni prezzo resta nella sua unità: niente viene sommato o combinato.'
    )
  }

  limited<T>(rows: T[]): T[] {
    return this.limit ? rows.slice(0, this.limit) : rows
  }

  productName(market: string) {
    const product = this.$store.state.agri.products[market]
    return product ? product.name : market
  }

  groupOf(market: string): string {
    const product = this.$store.state.agri.products[market]
    return product ? product.group : ''
  }

  categoryOf(market: string) {
    const product = this.$store.state.agri.products[market]
    return product ? product.category : ''
  }

  productTitle(market: string) {
    const product = this.$store.state.agri.products[market]
    return product ? `${market} · ${product.category_path}` : market
  }

  unitOf(market: string) {
    return this.$store.getters['agri/getUnit'](market) || ''
  }

  formatDates(dates: string[]) {
    return dates.map(formatDate).join(', ')
  }

  formatPrice(value: number) {
    return priceFormat.format(value)
  }

  formatSigned(value: number) {
    return signedFormat.format(value)
  }

  formatPercent(value: number) {
    return percentFormat.format(value)
  }

  formatRange(low: number | null, high: number | null) {
    if (low === null && high === null) {
      return 'non quotato'
    }

    if (low === null || high === null || low === high) {
      return priceFormat.format(low === null ? high : low)
    }

    return `${priceFormat.format(low)}–${priceFormat.format(high)}`
  }

  signClass(value: number) {
    return value > 0 ? '-up' : value < 0 ? '-down' : ''
  }

  go(week: string | null) {
    this.week = week
  }

  @Watch('borsa')
  resetWeek() {
    this.week = null
  }

  @Watch('borsa', { immediate: true })
  @Watch('week')
  @Watch('generatedAt')
  async load() {
    this.error = null

    if (!this.borsa) {
      this.bulletin = null
      return
    }

    const borsa = this.borsa
    const week = this.week
    this.loading = true

    try {
      const [bulletin, revisions] = await Promise.all([
        this.$store.dispatch('agri/fetchBulletin', {
          borsa,
          date: week || undefined
        }),
        this.hasRevisions
          ? this.$store.dispatch('agri/fetchRevisions', borsa)
          : Promise.resolve([])
      ])

      if (borsa === this.borsa && week === this.week) {
        this.bulletin = Object.freeze(bulletin)
        this.allRevisions = Object.freeze(revisions)
      }
    } catch (error) {
      this.error = `Bollettino non disponibile (${error.message})`
    } finally {
      this.loading = false
    }
  }
}
</script>

<style lang="scss" scoped>
.pane-bulletin {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-size: 12px;

  .-up {
    color: var(--theme-buy-base);
  }

  .-down {
    color: var(--theme-sell-base);
  }

  &__info {
    opacity: 0.6;
    margin: auto 0.25rem;
    cursor: help;
  }

  &__bar {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.25rem 4.5rem 0.25rem 0.5rem;
    flex-wrap: wrap;

    select {
      padding: 0.1rem 0.25rem;
      font-size: 11px;
    }
  }

  &__group {
    max-width: 16rem;
  }

  &__title {
    font-weight: bold;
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

  &__warning {
    margin: 0.25rem 0.5rem;
    padding: 0.4rem 0.5rem;
    border: 1px solid var(--theme-sell-base);
    border-radius: 4px;
    color: var(--theme-sell-base);
  }

  &__counts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    padding: 0.25rem 0.5rem;
    color: var(--theme-color-o75);
  }

  &__body {
    flex-grow: 1;
    overflow: auto;
    padding-bottom: 0.5rem;

    section {
      padding: 0 0.5rem;
    }

    h3 {
      font-size: 12px;
      margin: 0.75rem 0 0.25rem;
      font-weight: bold;

      small {
        font-weight: normal;
        margin-left: 0.25rem;
      }
    }

    p {
      margin: 0;
    }

    table {
      border-collapse: collapse;
      width: 100%;
      font-size: 11px;
    }

    td {
      padding: 0.1rem 0.35rem 0.1rem 0;
      white-space: nowrap;
    }

    .-name {
      max-width: 26rem;
      overflow: hidden;
      text-overflow: ellipsis;
      width: 100%;
    }

    .-num {
      text-align: right;
      font-family: $font-monospace;
    }

    .-unit {
      color: var(--theme-color-o50);
    }
  }
}
</style>
