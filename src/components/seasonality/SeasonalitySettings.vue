<template>
  <div>
    <div class="form-group mb16">
      <label>Prezzo di riferimento</label>
      <select
        class="form-control w-100"
        :value="settings.priceField"
        @change="
          $store.commit(paneId + '/SET_PRICE_FIELD', $event.target.value)
        "
      >
        <option value="mid">Punto medio (min+max)/2 — calcolato</option>
        <option value="low">Prezzo minimo pubblicato</option>
        <option value="high">Prezzo massimo pubblicato</option>
      </select>
    </div>
    <div class="form-group mb16">
      <label>Inizio dell’anno stagionale</label>
      <select
        class="form-control w-100"
        :value="settings.startMonth"
        @change="
          $store.commit(paneId + '/SET_START_MONTH', +$event.target.value)
        "
      >
        <option v-for="(label, index) of months" :key="index" :value="index">
          {{ label }} (settimana ISO {{ startWeeks[index] }})
        </option>
      </select>
      <p class="text-muted mt4 mb0">
        Per i prodotti raccolti in autunno (es. soia, mais) scegli il mese di
        raccolta, così una campagna non viene divisa tra due anni.
      </p>
    </div>
    <div class="form-group mb16">
      <label>Stagioni passate nelle statistiche</label>
      <select
        class="form-control w-100"
        :value="settings.historySeasons"
        @change="
          $store.commit(paneId + '/SET_HISTORY_SEASONS', +$event.target.value)
        "
      >
        <option :value="0">Tutte</option>
        <option :value="5">Ultime 5</option>
        <option :value="10">Ultime 10</option>
      </select>
    </div>
    <div class="form-group mb16">
      <label>Banda</label>
      <select
        class="form-control w-100"
        :value="settings.band"
        @change="$store.commit(paneId + '/SET_BAND', $event.target.value)"
      >
        <option value="minmax">Minimo – massimo delle stagioni passate</option>
        <option value="p10p90">
          10° – 90° percentile delle stagioni passate
        </option>
      </select>
      <p class="text-muted mt4 mb0">
        Banda e mediana sono disegnate solo nelle settimane quotate in almeno
        {{ minSeasons }} stagioni passate.
      </p>
    </div>
    <div class="form-group mb8">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="settings.indexed"
          @change="$store.commit(paneId + '/TOGGLE_INDEXED')"
        />
        <div></div>
        <span>Indice base 100 alla prima quotazione della stagione</span>
      </label>
      <p class="text-muted mt4 mb0">
        Valore calcolato: mostra l’andamento dentro la stagione a prescindere
        dal livello dei prezzi.
      </p>
    </div>
    <div class="form-group">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="settings.showPastSeasons"
          @change="$store.commit(paneId + '/TOGGLE_PAST_SEASONS')"
        />
        <div></div>
        <span>Mostra una linea per ogni stagione passata</span>
      </label>
      <p class="text-muted mt4 mb0">
        Dalla legenda del grafico si accendono e si spengono i singoli anni. Un
        anno spento resta nel calcolo di mediana e banda.
      </p>
    </div>
    <div v-if="years.length" class="form-group mt16">
      <label>Colore di ogni stagione passata</label>
      <div class="seasonality-colors">
        <div v-for="year of years" :key="year" class="seasonality-colors__item">
          <color-picker-control
            :value="colorOf(year)"
            @input="
              $store.commit(paneId + '/SET_SEASON_COLOR', {
                year,
                color: $event
              })
            "
          ></color-picker-control>
          <span>{{ labelOf(year) }}</span>
        </div>
      </div>
      <button
        v-if="Object.keys(settings.seasonColors).length"
        type="button"
        class="btn -text -small mt8"
        @click="$store.commit(paneId + '/RESET_SEASON_COLORS')"
      >
        Ripristina i colori
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import { MONTH_START_WEEKS, isoWeekOf, seasonLabel } from '@/utils/agriAnalysis'
import ColorPickerControl from '../framework/picker/ColorPickerControl.vue'
import { MONTHS_FULL, SEASONAL_MIN_SEASONS, getSeasonColor } from './constants'

@Component({
  name: 'SeasonalitySettings',
  components: { ColorPickerControl },
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class SeasonalitySettings extends Vue {
  paneId: string
  months = MONTHS_FULL.map(m => m[0].toUpperCase() + m.slice(1))
  startWeeks = MONTH_START_WEEKS
  minSeasons = SEASONAL_MIN_SEASONS

  get settings() {
    return this.$store.state[this.paneId]
  }

  // past seasons of the product shown, most recent first
  get years(): number[] {
    const products = this.$store.state.agri.products
    const market = this.$store.state.panes.panes[this.paneId].markets.find(
      m => products[m]
    )

    if (!market) {
      return []
    }

    const startWeek = MONTH_START_WEEKS[this.settings.startMonth]
    const [first, last] = [products[market].first, products[market].last].map(
      date => {
        const { year, week } = isoWeekOf(date)
        return week >= startWeek ? year : year - 1
      }
    )
    const years = []

    for (let year = last - 1; year >= first; year--) {
      years.push(year)
    }

    return years
  }

  labelOf(year: number) {
    return seasonLabel(year, this.settings.startMonth > 0)
  }

  colorOf(year: number) {
    return getSeasonColor(year, this.settings.seasonColors)
  }
}
</script>

<style lang="scss" scoped>
.seasonality-colors {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
  gap: 0.5rem;

  &__item {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
}
</style>
