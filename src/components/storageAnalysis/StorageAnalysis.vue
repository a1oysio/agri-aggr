<template>
  <div class="pane-storage">
    <pane-header
      ref="paneHeader"
      :paneId="paneId"
      :settings="
        () => import('@/components/storageAnalysis/StorageAnalysisDialog.vue')
      "
    >
      <template v-slot:menu>
        <div class="dropdown-item">
          <label class="checkbox-control -small" @click.stop>
            <input
              type="checkbox"
              class="form-control"
              :checked="settings.showCampaigns"
              @change="$store.commit(paneId + '/TOGGLE_CAMPAIGNS')"
            />
            <div></div>
            <span>Campagne passate</span>
          </label>
        </div>
        <div class="dropdown-divider"></div>
      </template>
      <i class="icon-info pane-storage__info" v-tippy :title="methodNote"></i>
    </pane-header>

    <div v-if="!market" class="pane-storage__message">
      Scegli un prodotto con la lente in alto a destra.
    </div>
    <div v-else-if="!terms || editing" class="pane-storage__form">
      <storage-terms-form
        :market="market"
        :cancelable="!!terms"
        @done="editing = false"
      />
    </div>
    <div v-else-if="error" class="pane-storage__message -error">
      {{ error }}
    </div>
    <div v-else-if="loading" class="pane-storage__message">Caricamento…</div>
    <div
      v-else-if="!analysis || !analysis.campaigns.length"
      class="pane-storage__message"
    >
      Nessuna quotazione di {{ market }} tra consegna e data limite.
    </div>
    <template v-else>
      <div class="pane-storage__terms">
        Consegna {{ fmtMonthDay(terms.start) }} · gratis fino al
        {{ freeUntil }} · {{ formatPrice(terms.cost) }} {{ costUnit }}
        {{ terms.period === 'week' ? 'a settimana' : 'al mese' }} dal
        {{ fmtMonthDay(terms.payFrom) }} · vendita entro il
        {{ fmtMonthDay(terms.sellBy) }}
        <button type="button" class="btn -text -small" @click="editing = true">
          <i class="icon-edit"></i>
        </button>
      </div>
      <div class="pane-storage__summary">
        <div v-for="(line, index) of summary" :key="index" v-html="line"></div>
      </div>
      <div ref="plot" class="pane-storage__plot">
        <svg
          v-if="width && height"
          :width="width"
          :height="height"
          @mousemove="onMouseMove"
          @mouseleave="hoverWeek = null"
        >
          <g class="pane-storage__grid">
            <line
              v-for="tick of yTicks"
              :key="'y' + tick.value"
              :x1="padding.left"
              :x2="width - padding.right"
              :y1="tick.y"
              :y2="tick.y"
              :class="tick.value === 0 && '-zero'"
            />
          </g>
          <g class="pane-storage__axis">
            <text
              v-for="tick of yTicks"
              :key="'yl' + tick.value"
              :x="padding.left - 4"
              :y="tick.y"
              text-anchor="end"
              dominant-baseline="middle"
            >
              {{ tick.label }}
            </text>
            <text
              v-for="tick of xTicks"
              :key="'xl' + tick.week"
              :x="tick.x"
              :y="height - padding.bottom + 12"
              text-anchor="middle"
            >
              {{ tick.label }}
            </text>
            <text :x="padding.left" :y="padding.top - 4">
              guadagno netto vs vendita alla consegna ({{ costUnit }})
            </text>
          </g>
          <g class="pane-storage__markers">
            <line
              v-if="analysis.payFromWeek !== null"
              :x1="xOf(analysis.payFromWeek)"
              :x2="xOf(analysis.payFromWeek)"
              :y1="padding.top"
              :y2="height - padding.bottom"
            />
            <text
              v-if="analysis.payFromWeek !== null"
              :x="xOf(analysis.payFromWeek) + 3"
              :y="padding.top + 10"
            >
              a pagamento
            </text>
            <line
              :x1="xOf(analysis.sellByWeek)"
              :x2="xOf(analysis.sellByWeek)"
              :y1="padding.top"
              :y2="height - padding.bottom"
              class="-deadline"
            />
            <text
              :x="xOf(analysis.sellByWeek) - 3"
              :y="padding.top + 10"
              text-anchor="end"
            >
              vendita entro
            </text>
          </g>

          <path
            v-for="(d, index) of bandPaths"
            :key="'band' + index"
            class="pane-storage__band"
            :d="d"
          />
          <path
            v-for="(d, index) of medianLine.paths"
            :key="'median' + index"
            class="pane-storage__median"
            :d="d"
          />
          <template v-if="settings.showCampaigns">
            <g
              v-for="line of pastLines"
              :key="line.label"
              class="pane-storage__past"
              :class="hoverCampaign === line.label && '-hover'"
            >
              <path v-for="(d, index) of line.paths" :key="index" :d="d" />
              <circle
                v-for="(dot, index) of line.dots"
                :key="'d' + index"
                :cx="dot.x"
                :cy="dot.y"
                r="1.5"
              />
            </g>
          </template>
          <g v-if="currentLine" class="pane-storage__current">
            <path v-for="(d, index) of currentLine.paths" :key="index" :d="d" />
            <circle
              v-for="(dot, index) of currentLine.dots"
              :key="'d' + index"
              :cx="dot.x"
              :cy="dot.y"
              r="2.5"
            />
          </g>
          <line
            v-if="hoverWeek !== null"
            class="pane-storage__crosshair"
            :x1="xOf(hoverWeek)"
            :x2="xOf(hoverWeek)"
            :y1="padding.top"
            :y2="height - padding.bottom"
          />
        </svg>
        <div v-if="hover" class="pane-storage__tooltip" :style="tooltipStyle">
          <div class="pane-storage__tooltip-title">
            {{ hover.week }}ª settimana dalla consegna (≈ {{ hover.date }})
          </div>
          <div v-if="hover.stats">
            Mediana {{ formatSigned(hover.stats.median) }} · min–max
            {{ formatSigned(hover.stats.min) }} …
            {{ formatSigned(hover.stats.max) }}
            <span class="text-muted"
              >({{ hover.stats.positive }} su {{ hover.stats.n }} in
              guadagno)</span
            >
          </div>
          <table>
            <tr
              v-for="row of hover.rows"
              :key="row.label"
              :class="row.current && '-current'"
            >
              <td>{{ row.label }}</td>
              <template v-if="row.sale">
                <td class="text-right">{{ formatSigned(row.sale.gain) }}</td>
                <td class="text-muted">
                  {{ formatDate(row.sale.date) }}:
                  {{ formatPrice(row.sale.price) }} −
                  {{ formatPrice(row.sale.cost) }}
                </td>
              </template>
              <td v-else colspan="2" class="text-muted">{{ row.note }}</td>
            </tr>
          </table>
        </div>
      </div>
      <div class="pane-storage__table hide-scrollbar">
        <table>
          <thead>
            <tr>
              <th>Campagna</th>
              <th>Consegna</th>
              <th>Momento migliore</th>
              <th>Alla data limite</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="campaign of analysis.campaigns"
              :key="campaign.label"
              :class="'-' + campaign.status"
              @mouseenter="hoverCampaign = campaign.label"
              @mouseleave="hoverCampaign = null"
            >
              <th>{{ campaign.label }}</th>
              <td v-tippy :title="saleTitle(campaign.delivery)">
                {{ formatDate(campaign.delivery.date) }}
                <strong>{{ formatPrice(campaign.delivery.price) }}</strong>
                <i
                  v-if="campaign.deliveryGapDays > 7"
                  class="icon-warning"
                  v-tippy
                  :title="`Prima quotazione ${campaign.deliveryGapDays} giorni dopo la data di consegna`"
                ></i>
              </td>
              <td v-tippy :title="saleTitle(campaign.best)">
                {{ formatDate(campaign.best.date) }}
                <strong :class="signClass(campaign.best.gain)">{{
                  formatSigned(campaign.best.gain)
                }}</strong>
              </td>
              <td v-tippy :title="saleTitle(campaign.deadline)">
                {{ formatDate(campaign.deadline.date) }}
                <strong :class="signClass(campaign.deadline.gain)">{{
                  formatSigned(campaign.deadline.gain)
                }}</strong>
                <i
                  v-if="
                    campaign.status !== 'ongoing' &&
                    campaign.deadlineGapDays > 7
                  "
                  class="icon-warning"
                  v-tippy
                  :title="`Ultima quotazione ${campaign.deadlineGapDays} giorni prima della data limite`"
                ></i>
              </td>
              <td class="text-muted">{{ statusLabel(campaign) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { Component, Mixins, Watch } from 'vue-property-decorator'

import PaneMixin from '@/mixins/paneMixin'
import PaneHeader from '../panes/PaneHeader.vue'
import StorageTermsForm from './StorageTermsForm.vue'
import {
  LATE_DELIVERY_DAYS,
  StorageAnalysis as StorageAnalysisData,
  StorageCampaign,
  StorageSale,
  StorageTerms,
  campaignWeekDate,
  computeStorage,
  quantile
} from '@/utils/agriAnalysis'
import { isAgriMarket } from '@/services/productsService'
import { niceTicks, runsToPaths, bandPath } from '@/utils/svgPlot'
import { costUnitOf, formatDate, formatMonthDay } from './format'
import { MONTHS, SEASONAL_MIN_SEASONS } from '../seasonality/constants'

const PRICE_FIELD_LABELS = {
  mid: 'punto medio (min+max)/2',
  low: 'prezzo minimo',
  high: 'prezzo massimo'
}

const priceFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 2
})

const signedFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero'
})

interface Line {
  label: string
  paths: string[]
  dots: { x: number; y: number }[]
}

@Component({
  components: { PaneHeader, StorageTermsForm },
  name: 'StorageAnalysis'
})
export default class StorageAnalysis extends Mixins(PaneMixin) {
  loading = false
  error: string = null
  editing = false
  points: [string, number | null, number | null][] = null
  width = 0
  height = 0
  hoverWeek: number = null
  hoverCampaign: string = null
  padding = { top: 16, right: 8, bottom: 18, left: 48 }
  formatDate = formatDate
  fmtMonthDay = formatMonthDay

  private _resizeObserver: ResizeObserver

  $refs!: {
    paneHeader: PaneHeader
    plot: HTMLElement
  }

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
    return costUnitOf(this.$store.getters['agri/getUnit'](this.market))
  }

  get freeUntil() {
    // day before payFrom
    const [m, d] = this.terms.payFrom.split('-').map(Number)
    const day = new Date(Date.UTC(2001, m - 1, d - 1))

    return `${day.getUTCDate().toString().padStart(2, '0')}/${(
      day.getUTCMonth() + 1
    )
      .toString()
      .padStart(2, '0')}`
  }

  get borsaMeta() {
    const borsa = this.market && this.market.split(':')[0].toLowerCase()
    const meta = borsa && this.$store.state.agri.meta[borsa]

    return meta ? meta.meta : null
  }

  get generatedAt() {
    return this.borsaMeta && this.borsaMeta.generated_at
  }

  get analysis(): StorageAnalysisData {
    if (!this.points || !this.terms) {
      return null
    }

    try {
      return computeStorage(
        this.points,
        this.terms,
        this.settings.priceField,
        this.borsaMeta && this.borsaMeta.last_date
      )
    } catch (error) {
      this.$nextTick(() => (this.error = error.message))
      return null
    }
  }

  get methodNote() {
    return (
      `Prezzo: ${PRICE_FIELD_LABELS[this.settings.priceField]}. ` +
      'Per ogni campagna: prezzo alla consegna = prima quotazione dalla data di consegna; ' +
      'per ogni quotazione successiva fino alla data limite, netto = prezzo − stoccaggio pagato ' +
      '(ogni settimana o mese iniziato dalla data di inizio pagamento si paga intero). ' +
      'Guadagno = netto − prezzo alla consegna. Si vende solo nelle settimane quotate, alla data di rilevazione. ' +
      'Mediana e banda min–max usano solo le campagne complete, ' +
      `nelle settimane quotate in almeno ${SEASONAL_MIN_SEASONS} campagne. ` +
      'Statistiche escluse per le campagne in corso, con dati incompleti o con la prima quotazione ' +
      `oltre ${LATE_DELIVERY_DAYS} giorni dopo la consegna. ` +
      'Non considera interessi, cali peso o costi di trasporto.'
    )
  }

  get complete() {
    return this.analysis.complete
  }

  get current(): StorageCampaign {
    const campaign = this.analysis.campaigns[0]
    return campaign && campaign.status === 'ongoing' ? campaign : null
  }

  get summary(): string[] {
    const lines = []
    const unit = this.costUnit
    const complete = this.complete
    const n = complete.length

    if (this.current) {
      const c = this.current
      const last = c.sales[c.sales.length - 1]

      lines.push(
        `Campagna in corso <strong>${c.label}</strong>: consegna ${formatDate(c.delivery.date)} a ${this.formatPrice(c.delivery.price)} ${unit}; ` +
          `ultima quotazione ${formatDate(last.date)} ${this.formatPrice(last.price)}, stoccaggio pagato ${this.formatPrice(last.cost)} → ` +
          `<strong class="${this.signClass(last.gain)}">${this.formatSigned(last.gain)} ${unit}</strong>.`
      )
    }

    if (!n) {
      lines.push('Nessuna campagna completa nei dati: niente statistiche.')
      return lines
    }

    const deadlineGains = complete
      .map(c => c.deadline.gain)
      .sort((a, b) => a - b)
    const deadlineWins = deadlineGains.filter(g => g > 0).length
    const median = quantile(deadlineGains, 0.5)

    let bestWeek = null

    for (const week in this.analysis.stats) {
      const stats = this.analysis.stats[week]

      if (
        stats.n >= SEASONAL_MIN_SEASONS &&
        (!bestWeek || stats.median > bestWeek.median)
      ) {
        bestWeek = stats
      }
    }

    lines.push(
      `Su ${n} campagne complete, tenere fino alla data limite ha reso più della consegna in ` +
        `<strong>${deadlineWins}</strong> (mediana <strong class="${this.signClass(median)}">${this.formatSigned(median)} ${unit}</strong>).` +
        (bestWeek
          ? ` Settimana con la mediana più alta: ${bestWeek.week}ª dalla consegna (≈ ${this.weekDate(bestWeek.week)}), ` +
            `<strong class="${this.signClass(bestWeek.median)}">${this.formatSigned(bestWeek.median)} ${unit}</strong>, in guadagno in ${bestWeek.positive} su ${bestWeek.n}.`
          : '') +
        (n < SEASONAL_MIN_SEASONS
          ? ' <span class="-warning">(storico insufficiente)</span>'
          : '')
    )

    return lines
  }

  get maxWeek() {
    let max = this.analysis.sellByWeek || 0

    for (const campaign of this.analysis.campaigns) {
      max = Math.max(max, campaign.sales[campaign.sales.length - 1].week)
    }

    return Math.max(1, max)
  }

  xOf(week: number) {
    const inner = this.width - this.padding.left - this.padding.right
    return this.padding.left + (week / this.maxWeek) * inner
  }

  get shownCampaigns() {
    return this.settings.showCampaigns
      ? this.analysis.campaigns
      : this.analysis.campaigns.filter(c => c === this.current)
  }

  get yDomain(): [number, number] {
    const values = [0]

    for (const campaign of this.shownCampaigns) {
      for (const sale of campaign.sales) {
        values.push(sale.gain)
      }
    }

    for (const week in this.analysis.stats) {
      const stats = this.analysis.stats[week]

      if (stats.n >= SEASONAL_MIN_SEASONS) {
        values.push(stats.min, stats.max)
      }
    }

    const min = Math.min(...values)
    const max = Math.max(...values)
    const margin = (max - min || 1) * 0.05

    return [min - margin, max + margin]
  }

  yOf(value: number) {
    const [min, max] = this.yDomain
    const inner = this.height - this.padding.top - this.padding.bottom

    return this.padding.top + (1 - (value - min) / (max - min)) * inner
  }

  get yTicks() {
    const [min, max] = this.yDomain

    return niceTicks(min, max, Math.floor(this.height / 40)).map(value => ({
      value,
      y: this.yOf(value),
      label: signedFormat.format(value)
    }))
  }

  weekDate(week: number) {
    const [, m, d] = campaignWeekDate(this.analysis, week).split('-')
    return `${d}/${m}`
  }

  get xTicks() {
    // first week of each month in the latest campaign
    const ticks = []
    let lastX = -Infinity
    let lastMonth = null

    for (let week = 0; week <= this.maxWeek; week++) {
      const month = +campaignWeekDate(this.analysis, week).slice(5, 7)

      if (month !== lastMonth) {
        const x = this.xOf(week)

        if (lastMonth !== null && x - lastX >= 28) {
          ticks.push({ week, x, label: MONTHS[month - 1] })
          lastX = x
        }

        lastMonth = month
      }
    }

    return ticks
  }

  weekSeries(getValue: (week: number) => number | null) {
    const points = []

    for (let week = 0; week <= this.maxWeek; week++) {
      const value = getValue(week)
      points.push(
        value === null || value === undefined
          ? null
          : { x: this.xOf(week), y: this.yOf(value) }
      )
    }

    return points
  }

  campaignLine(campaign: StorageCampaign): Line {
    const byWeek = {}

    for (const sale of campaign.sales) {
      byWeek[sale.week] = sale.gain
    }

    // from the delivery week on: earlier weeks are not part of the campaign
    const first = campaign.delivery.week
    const line = runsToPaths(
      this.weekSeries(week => (week >= first ? byWeek[week] : undefined))
    )

    return { label: campaign.label, ...line }
  }

  get pastLines(): Line[] {
    if (!this.width) {
      return []
    }

    return this.analysis.campaigns
      .filter(c => c !== this.current)
      .map(c => this.campaignLine(c))
  }

  get currentLine(): Line {
    if (!this.width || !this.current) {
      return null
    }

    return this.campaignLine(this.current)
  }

  statsValue(week: number, key: 'median' | 'min' | 'max') {
    const stats = this.analysis.stats[week]

    return stats && stats.n >= SEASONAL_MIN_SEASONS ? stats[key] : null
  }

  get medianLine() {
    if (!this.width) {
      return { paths: [], dots: [] }
    }

    return runsToPaths(this.weekSeries(week => this.statsValue(week, 'median')))
  }

  get bandPaths() {
    if (!this.width) {
      return []
    }

    const upper = runsToPaths(this.weekSeries(w => this.statsValue(w, 'max')))
    const lower = runsToPaths(this.weekSeries(w => this.statsValue(w, 'min')))

    return upper.paths.map((d, index) => bandPath(d, lower.paths[index]))
  }

  get hover() {
    if (this.hoverWeek === null || !this.analysis) {
      return null
    }

    const week = this.hoverWeek
    const stats = this.analysis.stats[week]

    return {
      week,
      date: this.weekDate(week),
      stats: stats && stats.n ? stats : null,
      rows: this.shownCampaigns
        .filter(c => week >= c.delivery.week && week <= this.weeksToSellBy(c))
        .map(c => ({
          label: c.label,
          current: c === this.current,
          sale: c.sales.find(s => s.week === week) || null,
          note:
            c === this.current && week > c.sales[c.sales.length - 1].week
              ? 'non ancora pubblicato'
              : 'non quotato'
        }))
    }
  }

  weeksToSellBy(campaign: StorageCampaign) {
    const start = campaign.dates.start
    const toDay = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000
    const monday = (date: string) =>
      toDay(date) - ((new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7)

    return (monday(campaign.dates.sellBy) - monday(start)) / 7
  }

  get tooltipStyle() {
    const x = this.xOf(this.hoverWeek)

    return x > this.width / 2
      ? { right: this.width - x + 8 + 'px', top: this.padding.top + 'px' }
      : { left: x + 8 + 'px', top: this.padding.top + 'px' }
  }

  saleTitle(sale: StorageSale) {
    const periods =
      sale.periods === 0
        ? 'stoccaggio gratuito'
        : `${sale.periods} ${
            this.terms.period === 'week'
              ? sale.periods === 1
                ? 'settimana'
                : 'settimane'
              : sale.periods === 1
                ? 'mese'
                : 'mesi'
          } × ${this.formatPrice(this.terms.cost)} = ${this.formatPrice(sale.cost)}`

    return (
      `${formatDate(sale.date)}: prezzo ${this.formatPrice(sale.price)} ${this.costUnit}, ` +
      `${periods}, netto ${this.formatPrice(sale.net)}, ` +
      `guadagno ${this.formatSigned(sale.gain)}` +
      (sale.gainPct !== null
        ? ` (${signedFormat.format(+sale.gainPct.toFixed(1))}%)`
        : '')
    )
  }

  statusLabel(campaign: StorageCampaign) {
    return campaign.status === 'ongoing'
      ? 'in corso'
      : campaign.status === 'truncated'
        ? 'dati incompleti'
        : campaign.status === 'late'
          ? 'consegna tardiva'
          : ''
  }

  signClass(value: number) {
    return value > 0 ? '-up' : value < 0 ? '-down' : ''
  }

  formatPrice(value: number) {
    return priceFormat.format(value)
  }

  formatSigned(value: number) {
    return signedFormat.format(value)
  }

  onMouseMove(event: MouseEvent) {
    const rect = (event.currentTarget as SVGElement).getBoundingClientRect()
    const inner = this.width - this.padding.left - this.padding.right
    const week = Math.round(
      ((event.clientX - rect.left - this.padding.left) / inner) * this.maxWeek
    )

    this.hoverWeek = week >= 0 && week <= this.maxWeek ? week : null
  }

  updateSize() {
    const plot = this.$refs.plot

    if (!plot) {
      return
    }

    this.width = plot.clientWidth
    this.height = plot.clientHeight
  }

  @Watch('analysis')
  @Watch('editing')
  observePlot() {
    this.$nextTick(() => {
      const plot = this.$refs.plot

      if (!plot) {
        return
      }

      if (!this._resizeObserver) {
        this._resizeObserver = new ResizeObserver(() => this.updateSize())
      }

      this._resizeObserver.disconnect()
      this._resizeObserver.observe(plot)
      this.updateSize()
    })
  }

  beforeDestroy() {
    if (this._resizeObserver) {
      this._resizeObserver.disconnect()
    }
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
.pane-storage {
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

  ::v-deep .-up {
    color: var(--theme-buy-base);
  }

  ::v-deep .-down {
    color: var(--theme-sell-base);
  }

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

  &__terms {
    padding: 0.25rem 0.5rem 0;
    color: var(--theme-color-o50);
    font-size: 11px;

    .btn {
      padding: 0 0.25rem;
    }
  }

  &__summary {
    padding: 0.15rem 0.5rem 0.25rem;
    color: var(--theme-color-o75);

    ::v-deep strong {
      font-family: $font-monospace;
    }
  }

  &__plot {
    position: relative;
    flex: 3 1 0;
    min-height: 80px;
    overflow: hidden;

    svg {
      display: block;
    }
  }

  &__grid line {
    stroke: var(--theme-color-o10);

    &.-zero {
      stroke: var(--theme-color-o50);
    }
  }

  &__axis text,
  &__markers text {
    fill: var(--theme-color-o50);
    font-size: 10px;
    font-family: $font-monospace;
  }

  &__markers line {
    stroke: var(--theme-color-o20);
    stroke-dasharray: 2 2;

    &.-deadline {
      stroke: var(--theme-sell-base);
    }
  }

  &__band {
    fill: var(--theme-color-o10);
  }

  &__median {
    fill: none;
    stroke: var(--theme-color-o75);
    stroke-width: 1.5;
    stroke-dasharray: 4 3;
  }

  &__past {
    path {
      fill: none;
      stroke: var(--theme-color-o20);
    }

    circle {
      fill: var(--theme-color-o20);
    }

    &.-hover {
      path {
        stroke: var(--theme-color-base);
        stroke-width: 1.5;
      }

      circle {
        fill: var(--theme-color-base);
      }
    }
  }

  &__current {
    path {
      fill: none;
      stroke: var(--theme-buy-base);
      stroke-width: 2.5;
    }

    circle {
      fill: var(--theme-buy-base);
    }
  }

  &__crosshair {
    stroke: var(--theme-color-o50);
    pointer-events: none;
  }

  &__tooltip {
    position: absolute;
    pointer-events: none;
    background-color: var(--theme-background-base);
    border: 1px solid var(--theme-color-o20);
    border-radius: 4px;
    padding: 0.35rem 0.5rem;
    font-size: 11px;
    max-width: 340px;
    z-index: 2;

    table {
      margin-top: 0.25rem;
      border-collapse: collapse;
      font-family: $font-monospace;

      td {
        padding: 0 0.35rem 0 0;
        white-space: nowrap;
      }

      tr.-current td {
        color: var(--theme-buy-base);
        font-weight: bold;
      }
    }
  }

  &__tooltip-title {
    font-weight: bold;
  }

  &__table {
    flex: 2 1 0;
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
