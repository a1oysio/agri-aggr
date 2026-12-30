<template>
  <div class="pane-seasonality">
    <pane-header
      ref="paneHeader"
      :paneId="paneId"
      :settings="() => import('@/components/seasonality/SeasonalityDialog.vue')"
    >
      <template v-slot:menu>
        <div class="dropdown-item">
          <label class="checkbox-control -small" @click.stop>
            <input
              type="checkbox"
              class="form-control"
              :checked="settings.indexed"
              @change="$store.commit(paneId + '/TOGGLE_INDEXED')"
            />
            <div></div>
            <span>Indice base 100</span>
          </label>
        </div>
        <div class="dropdown-item">
          <label class="checkbox-control -small" @click.stop>
            <input
              type="checkbox"
              class="form-control"
              :checked="settings.showPastSeasons"
              @change="$store.commit(paneId + '/TOGGLE_PAST_SEASONS')"
            />
            <div></div>
            <span>Stagioni passate</span>
          </label>
        </div>
        <div class="dropdown-divider"></div>
      </template>
      <i
        class="icon-info pane-seasonality__info"
        v-tippy
        :title="methodNote"
      ></i>
    </pane-header>

    <div v-if="!market" class="pane-seasonality__message">
      Scegli un prodotto con la lente in alto a destra.
    </div>
    <div v-else-if="error" class="pane-seasonality__message -error">
      {{ error }}
    </div>
    <div v-else-if="loading" class="pane-seasonality__message">
      Caricamento…
    </div>
    <div
      v-else-if="!seasonality || !seasonality.seasons.length"
      class="pane-seasonality__message"
    >
      Nessuna rilevazione quotata per {{ market }}.
    </div>
    <template v-else>
      <div class="pane-seasonality__bar">
        <label>
          Inizio campagna
          <select
            class="form-control"
            :value="settings.startMonth"
            @change="
              $store.commit(paneId + '/SET_START_MONTH', +$event.target.value)
            "
          >
            <option
              v-for="(label, index) of months"
              :key="index"
              :value="index"
            >
              {{ label }}
            </option>
          </select>
        </label>
        <div class="pane-seasonality__summary" v-html="summary"></div>
      </div>
      <div ref="plot" class="pane-seasonality__plot">
        <svg
          v-if="width && height"
          :width="width"
          :height="height"
          @mousemove="onMouseMove"
          @mouseleave="hoverIndex = null"
        >
          <g class="pane-seasonality__grid">
            <line
              v-for="tick of yTicks"
              :key="'y' + tick.value"
              :x1="padding.left"
              :x2="width - padding.right"
              :y1="tick.y"
              :y2="tick.y"
            />
            <line
              v-for="tick of xTicks"
              :key="'x' + tick.label"
              :x1="tick.x"
              :x2="tick.x"
              :y1="padding.top"
              :y2="height - padding.bottom"
            />
          </g>
          <g class="pane-seasonality__axis">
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
              :key="'xl' + tick.label"
              :x="tick.x + 2"
              :y="height - padding.bottom + 12"
            >
              {{ tick.label }}
            </text>
            <text :x="padding.left" :y="padding.top - 4">{{ unitLabel }}</text>
          </g>

          <path
            v-for="(d, index) of bandPaths"
            :key="'band' + index"
            class="pane-seasonality__band"
            :d="d"
          />
          <path
            v-for="(d, index) of medianPaths"
            :key="'median' + index"
            class="pane-seasonality__median"
            :d="d"
          />

          <template v-if="settings.showPastSeasons">
            <g
              v-for="line of pastLines"
              :key="line.label"
              class="pane-seasonality__past"
              :class="hoverSeason === line.label && '-hover'"
              :style="{ color: line.color }"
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

          <g v-if="lastLine" class="pane-seasonality__last">
            <path v-for="(d, index) of lastLine.paths" :key="index" :d="d" />
            <circle
              v-for="(dot, index) of lastLine.dots"
              :key="'d' + index"
              :cx="dot.x"
              :cy="dot.y"
              r="2.5"
            />
          </g>

          <line
            v-if="hoverIndex !== null"
            class="pane-seasonality__crosshair"
            :x1="xOf(hoverIndex)"
            :x2="xOf(hoverIndex)"
            :y1="padding.top"
            :y2="height - padding.bottom"
          />
        </svg>
        <div
          v-if="hover"
          class="pane-seasonality__tooltip"
          :style="tooltipStyle"
        >
          <div class="pane-seasonality__tooltip-title">
            Settimana ISO {{ hover.week }}
          </div>
          <div v-if="hover.stats" class="pane-seasonality__tooltip-stats">
            Mediana {{ formatValue(hover.stats.median) }} · {{ bandLabel }}
            {{ formatValue(hover.band[0]) }} –
            {{ formatValue(hover.band[1]) }}
            <span class="text-muted">({{ hover.stats.n }} stagioni)</span>
          </div>
          <div v-else class="text-muted">Nessuna stagione passata quotata</div>
          <table>
            <tr
              v-for="row of hover.rows"
              :key="row.label"
              :class="row.last && '-last'"
            >
              <td>
                <i
                  class="pane-seasonality__swatch"
                  :style="{ backgroundColor: row.color }"
                ></i
                >{{ row.label }}
              </td>
              <td class="text-right">
                {{ row.point ? formatValue(row.point.value) : '—' }}
              </td>
              <td class="text-muted">
                {{ row.point ? formatDate(row.point.date) : row.note }}
              </td>
            </tr>
          </table>
        </div>
      </div>
      <div class="pane-seasonality__legend">
        <span class="-last">— {{ seasonality.last.label }}</span>
        <span class="-median">- - mediana</span>
        <span class="-band">▮ {{ bandLabel }}</span>
        <template v-if="settings.showPastSeasons">
          <button
            v-for="season of seasonality.history"
            :key="season.label"
            type="button"
            class="-past"
            :class="settings.hiddenSeasons[season.year] && '-off'"
            :aria-pressed="
              settings.hiddenSeasons[season.year] ? 'false' : 'true'
            "
            @click="$store.commit(paneId + '/TOGGLE_SEASON', season.year)"
            @mouseenter="hoverSeason = season.label"
            @mouseleave="hoverSeason = null"
            @focus="hoverSeason = season.label"
            @blur="hoverSeason = null"
          >
            <i
              class="pane-seasonality__swatch"
              :style="{ backgroundColor: colorOf(season) }"
            ></i
            >{{ season.label }}
          </button>
          <button
            type="button"
            class="-all"
            @click="$store.commit(paneId + '/SET_HIDDEN_SEASONS', [])"
          >
            Tutte
          </button>
          <button
            type="button"
            class="-all"
            @click="
              $store.commit(
                paneId + '/SET_HIDDEN_SEASONS',
                seasonality.history.map(season => season.year)
              )
            "
          >
            Nessuna
          </button>
        </template>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { Component, Mixins, Watch } from 'vue-property-decorator'

import PaneMixin from '@/mixins/paneMixin'
import PaneHeader from '../panes/PaneHeader.vue'
import {
  MONTH_START_WEEKS,
  Season,
  SeasonPoint,
  Seasonality as SeasonalityData,
  computeSeasonality,
  isoWeekOf
} from '@/utils/agriAnalysis'
import { isAgriMarket } from '@/services/productsService'
import {
  MONTHS,
  MONTHS_FULL,
  SEASONAL_MIN_SEASONS,
  getSeasonColor
} from './constants'
import { niceStep } from '@/utils/svgPlot'

const PRICE_FIELD_LABELS = {
  mid: 'punto medio (min+max)/2',
  low: 'prezzo minimo',
  high: 'prezzo massimo'
}

const priceFormat = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4
})

const indexFormat = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1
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

function hasWeek53(isoYear: number) {
  return isoWeekOf(`${isoYear}-12-28`).week === 53
}

interface Line {
  label: string
  paths: string[]
  dots: { x: number; y: number }[] // isolated observations (no neighbour)
}

@Component({
  components: { PaneHeader },
  name: 'Seasonality'
})
export default class Seasonality extends Mixins(PaneMixin) {
  loading = false
  error: string = null
  points: [string, number | null, number | null][] = null
  width = 0
  height = 0
  hoverIndex: number = null
  hoverSeason: string = null
  padding = { top: 16, right: 8, bottom: 18, left: 48 }
  formatDate = formatDate
  months = MONTHS_FULL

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

  get unit(): string {
    return this.market ? this.$store.getters['agri/getUnit'](this.market) : null
  }

  get unitLabel() {
    return this.settings.indexed
      ? 'indice, base 100 = 1ª quotazione della stagione'
      : this.unit || ''
  }

  get bandLabel() {
    return this.settings.band === 'p10p90' ? 'p10–p90' : 'min–max'
  }

  get generatedAt() {
    const borsa = this.market && this.market.split(':')[0].toLowerCase()
    const meta = borsa && this.$store.state.agri.meta[borsa]

    return meta ? meta.meta.generated_at : null
  }

  get seasonality(): SeasonalityData {
    if (!this.points) {
      return null
    }

    try {
      return computeSeasonality(this.points, {
        field: this.settings.priceField,
        startWeek: MONTH_START_WEEKS[this.settings.startMonth],
        indexed: this.settings.indexed,
        historySeasons: this.settings.historySeasons || null
      })
    } catch (error) {
      // never drop an observation silently
      this.$nextTick(() => (this.error = `Dati non coerenti: ${error.message}`))
      return null
    }
  }

  get methodNote() {
    return (
      `Una linea per stagione (${PRICE_FIELD_LABELS[this.settings.priceField]}), ` +
      'per settimana ISO della data di rilevazione. ' +
      'Mediana e banda sono calcolate sulle stagioni passate (l’ultima esclusa), ' +
      `solo nelle settimane quotate in almeno ${SEASONAL_MIN_SEASONS} stagioni. ` +
      'Gli anni spenti nella legenda restano nel calcolo. ' +
      'Le settimane non quotate restano vuote: nessun riempimento. ' +
      'La settimana 53 esiste solo in alcuni anni: dove manca, la linea passa dalla 52 alla 1.' +
      (this.settings.indexed
        ? ' Indice = prezzo / prima quotazione della stagione × 100 (calcolato).'
        : '')
    )
  }

  /** past seasons drawn: turned on in the legend */
  get visibleHistory(): Season[] {
    return this.settings.showPastSeasons
      ? this.seasonality.history.filter(
          season => !this.settings.hiddenSeasons[season.year]
        )
      : []
  }

  colorOf(season: Season) {
    return season === this.seasonality.last
      ? 'var(--theme-buy-base)'
      : getSeasonColor(season.year, this.settings.seasonColors)
  }

  // x axis: index in seasonal order (0..52)
  xOf(index: number) {
    const inner = this.width - this.padding.left - this.padding.right
    return this.padding.left + (index / 52) * inner
  }

  get yDomain(): [number, number] {
    const values: number[] = []
    const data = this.seasonality

    if (!data) {
      return [0, 1]
    }

    const seasons = [data.last, ...this.visibleHistory]

    for (const season of seasons) {
      for (const week in season.points) {
        if (season.points[week].value !== null) {
          values.push(season.points[week].value)
        }
      }
    }

    for (const week in data.stats) {
      if (data.stats[week].n >= SEASONAL_MIN_SEASONS) {
        values.push(
          this.statsValue(+week, 'band-low'),
          this.statsValue(+week, 'band-high')
        )
      }
    }

    if (!values.length) {
      return [0, 1]
    }

    let min = Math.min(...values)
    let max = Math.max(...values)

    if (min === max) {
      min -= 1
      max += 1
    }

    const margin = (max - min) * 0.05

    return [min - margin, max + margin]
  }

  yOf(value: number) {
    const [min, max] = this.yDomain
    const inner = this.height - this.padding.top - this.padding.bottom

    return this.padding.top + (1 - (value - min) / (max - min)) * inner
  }

  get yTicks() {
    const [min, max] = this.yDomain
    const step = niceStep(max - min, Math.max(2, Math.floor(this.height / 40)))
    const ticks = []

    for (
      let value = Math.ceil(min / step) * step;
      value <= max;
      value += step
    ) {
      ticks.push({
        value,
        y: this.yOf(value),
        label: priceFormat.format(+value.toPrecision(12))
      })
    }

    return ticks
  }

  get xTicks() {
    if (!this.seasonality) {
      return []
    }

    const order = this.seasonality.order
    const minSpacing = 28
    let lastX = -Infinity

    return MONTH_START_WEEKS.map((week, month) => ({
      label: MONTHS[month],
      x: this.xOf(order.indexOf(week))
    }))
      .sort((a, b) => a.x - b.x)
      .filter(tick => {
        if (tick.x - lastX < minSpacing) {
          return false
        }

        lastX = tick.x
        return true
      })
  }

  /**
   * Polylines of consecutive weeks. A missing week breaks the line, except
   * week 53 in a year that has no week 53 (it does not exist, nothing missing).
   */
  buildLine(
    label: string,
    getValue: (week: number) => number | null,
    skip53: boolean
  ): Line {
    const order = this.seasonality.order
    const runs: { x: number; y: number }[][] = []
    let run: { x: number; y: number }[] = []

    order.forEach((week, index) => {
      if (week === 53 && skip53) {
        return
      }

      const value = getValue(week)

      if (value === null || value === undefined) {
        if (run.length) {
          runs.push(run)
        }
        run = []
        return
      }

      run.push({ x: this.xOf(index), y: this.yOf(value) })
    })

    if (run.length) {
      runs.push(run)
    }

    return {
      label,
      paths: runs
        .filter(r => r.length > 1)
        .map(
          r => 'M' + r.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L')
        ),
      dots: runs.filter(r => r.length === 1).map(r => r[0])
    }
  }

  seasonLine(season: Season): Line {
    // the week-53 slot belongs to the ISO year in which the season starts
    return this.buildLine(
      season.label,
      week => (season.points[week] ? season.points[week].value : null),
      !hasWeek53(season.year)
    )
  }

  statsValue(week: number, key: 'median' | 'band-low' | 'band-high') {
    const stats = this.seasonality.stats[week]

    if (!stats || stats.n < SEASONAL_MIN_SEASONS) {
      return null
    }

    if (key === 'median') {
      return stats.median
    }

    if (this.settings.band === 'p10p90') {
      return key === 'band-low' ? stats.p10 : stats.p90
    }

    return key === 'band-low' ? stats.min : stats.max
  }

  get skipStats53() {
    const stats = this.seasonality.stats[53]
    return !stats || stats.n < SEASONAL_MIN_SEASONS
  }

  get lastLine(): Line {
    if (!this.seasonality || !this.width) {
      return null
    }

    return this.seasonLine(this.seasonality.last)
  }

  get pastLines(): (Line & { color: string })[] {
    if (!this.seasonality || !this.width) {
      return []
    }

    return this.visibleHistory.map(season => ({
      ...this.seasonLine(season),
      color: this.colorOf(season)
    }))
  }

  get medianPaths() {
    if (!this.seasonality || !this.width) {
      return []
    }

    const line = this.buildLine(
      'median',
      week => this.statsValue(week, 'median'),
      this.skipStats53
    )

    return line.paths
  }

  get bandPaths() {
    if (!this.seasonality || !this.width) {
      return []
    }

    const high = this.buildLine(
      'high',
      week => this.statsValue(week, 'band-high'),
      this.skipStats53
    )
    const low = this.buildLine(
      'low',
      week => this.statsValue(week, 'band-low'),
      this.skipStats53
    )

    // same weeks on both sides: runs match one to one
    return high.paths.map((d, index) => {
      const back = low.paths[index].slice(1).split('L').reverse().join('L')

      return `${d}L${back}Z`
    })
  }

  get summary() {
    const data = this.seasonality
    const position = data.position
    const value = (v: number) =>
      this.formatValue(v) +
      (this.settings.indexed ? '' : ' ' + (this.unit || ''))

    if (!position) {
      const lastPoint = Object.values(data.last.points).sort((a, b) =>
        a.date < b.date ? 1 : -1
      )[0]

      return (
        `Ultima rilevazione ${formatDate(lastPoint.date)}: ${value(lastPoint.value)}` +
        ' — nessuna stagione passata quotata nella stessa settimana.'
      )
    }

    const above = position.below
    const warning =
      position.n < SEASONAL_MIN_SEASONS
        ? ' <span class="-warning">(storico insufficiente)</span>'
        : ''

    return (
      `Ultima rilevazione ${formatDate(position.point.date)} ` +
      `(sett. ${position.point.week}): <strong>${value(position.point.value)}</strong> — ` +
      `sopra ${above} stagioni su ${position.n}` +
      (position.equal ? ` (${position.equal} pari)` : '') +
      ` nella stessa settimana, ${Math.round(position.rank)}° percentile` +
      (position.vsMedianPct !== null
        ? `, ${percentFormat.format(position.vsMedianPct)}% sulla mediana`
        : '') +
      warning
    )
  }

  get hover() {
    if (this.hoverIndex === null || !this.seasonality) {
      return null
    }

    const week = this.seasonality.order[this.hoverIndex]
    const stats = this.seasonality.stats[week]
    const rows = [this.seasonality.last, ...this.visibleHistory]
      .filter(season => week !== 53 || hasWeek53(season.year))
      .map(season => ({
        label: season.label,
        last: season === this.seasonality.last,
        color: this.colorOf(season),
        point: (season.points[week] || null) as SeasonPoint,
        note: this.missingNote(season, this.hoverIndex)
      }))

    return {
      week,
      rows,
      stats: stats && stats.n ? stats : null,
      band: stats
        ? this.settings.band === 'p10p90'
          ? [stats.p10, stats.p90]
          : [stats.min, stats.max]
        : null
    }
  }

  /**
   * Why a season has no point at this position: outside the published data
   * (before the first or after the latest observation) or not quoted.
   */
  missingNote(season: Season, index: number) {
    const seasons = this.seasonality.seasons
    const order = this.seasonality.order
    const indexes = Object.keys(season.points).map(week => order.indexOf(+week))

    if (
      season === seasons[seasons.length - 1] &&
      index < Math.min(...indexes)
    ) {
      return 'prima dei dati'
    }

    if (season === seasons[0] && index > Math.max(...indexes)) {
      return 'non ancora pubblicato'
    }

    return 'non quotato'
  }

  get tooltipStyle() {
    const x = this.xOf(this.hoverIndex)
    const left = x > this.width / 2

    return left
      ? { right: this.width - x + 8 + 'px', top: this.padding.top + 'px' }
      : { left: x + 8 + 'px', top: this.padding.top + 'px' }
  }

  formatValue(value: number) {
    if (value === null || value === undefined) {
      return '—'
    }

    return this.settings.indexed
      ? indexFormat.format(value)
      : priceFormat.format(value)
  }

  onMouseMove(event: MouseEvent) {
    const rect = (event.currentTarget as SVGElement).getBoundingClientRect()
    const inner = this.width - this.padding.left - this.padding.right
    const index = Math.round(
      ((event.clientX - rect.left - this.padding.left) / inner) * 52
    )

    this.hoverIndex = index >= 0 && index <= 52 ? index : null
  }

  updateSize() {
    const plot = this.$refs.plot

    if (!plot) {
      return
    }

    this.width = plot.clientWidth
    this.height = plot.clientHeight
  }

  @Watch('seasonality')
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
.pane-seasonality {
  display: flex;
  flex-direction: column;
  height: 100%;
  font-size: 12px;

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
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
    padding: 0.25rem 0.5rem;

    label {
      color: var(--theme-color-o75);
      white-space: nowrap;
    }

    select {
      padding: 0.1rem 0.25rem;
      font-size: 11px;
    }
  }

  &__swatch {
    display: inline-block;
    width: 0.65em;
    height: 0.65em;
    margin-right: 0.35em;
    border-radius: 2px;
  }

  &__summary {
    color: var(--theme-color-o75);

    ::v-deep .-warning {
      color: var(--theme-sell-base);
    }

    ::v-deep strong {
      color: var(--theme-color-base);
      font-family: $font-monospace;
    }
  }

  &__plot {
    position: relative;
    flex-grow: 1;
    min-height: 0;
    overflow: hidden;

    svg {
      display: block;
    }
  }

  &__grid line {
    stroke: var(--theme-color-o10);
    stroke-width: 1;
  }

  &__axis text {
    fill: var(--theme-color-o50);
    font-size: 10px;
    font-family: $font-monospace;
  }

  &__band {
    fill: var(--theme-color-o10);
    stroke: none;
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
      stroke: currentColor;
      stroke-width: 1.25;
    }

    circle {
      fill: currentColor;
    }

    &.-hover path {
      stroke-width: 3;
    }
  }

  &__last {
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
    stroke-width: 1;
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
    max-width: 280px;
    z-index: 2;

    table {
      margin-top: 0.25rem;
      border-collapse: collapse;
      font-family: $font-monospace;

      td {
        padding: 0 0.35rem 0 0;
        white-space: nowrap;
      }

      tr.-last td {
        color: var(--theme-buy-base);
        font-weight: bold;
      }
    }
  }

  &__tooltip-title {
    font-weight: bold;
  }

  &__legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    padding: 0.25rem 0.5rem;
    color: var(--theme-color-o50);
    font-size: 11px;

    .-last {
      color: var(--theme-buy-base);
    }

    .-median {
      color: var(--theme-color-o75);
    }

    button {
      padding: 0;
      border: 0;
      background: none;
      color: var(--theme-color-o75);
      font: inherit;
      cursor: pointer;

      &:hover,
      &:focus-visible {
        color: var(--theme-color-base);
      }

      &.-off {
        opacity: 0.45;
        text-decoration: line-through;
      }

      &.-all {
        text-decoration: underline;
      }
    }
  }
}
</style>
