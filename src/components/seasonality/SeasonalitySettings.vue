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
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import { MONTH_START_WEEKS } from '@/utils/agriAnalysis'
import { MONTHS_FULL, SEASONAL_MIN_SEASONS } from './constants'

@Component({
  name: 'SeasonalitySettings',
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
}
</script>
