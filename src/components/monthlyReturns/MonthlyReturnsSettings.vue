<template>
  <div>
    <div class="form-group mb16">
      <label>Calcolo della variazione</label>
      <select
        class="form-control w-100"
        :value="settings.method"
        @change="$store.commit(paneId + '/SET_METHOD', $event.target.value)"
      >
        <option v-for="(label, id) of methods" :key="id" :value="id">
          {{ label }}
        </option>
      </select>
      <p class="text-muted mt4 mb0">{{ methodNotes[settings.method] }}</p>
    </div>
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
      <p class="text-muted mt4 mb0">
        Se la borsa pubblica un solo valore tra minimo e massimo, si usa quello.
      </p>
    </div>
    <div class="form-group mb16">
      <label>Ogni riga parte da</label>
      <select
        class="form-control w-100"
        :value="settings.startMonth"
        @change="
          $store.commit(paneId + '/SET_START_MONTH', +$event.target.value)
        "
      >
        <option v-for="(label, index) of months" :key="index" :value="index">
          {{ label }}
        </option>
      </select>
      <p class="text-muted mt4 mb0">
        Scegli il mese di raccolta per avere una riga per campagna.
      </p>
    </div>
    <div class="form-group mb16">
      <label>Riepiloghi</label>
      <label
        v-for="(label, prop) of summaries"
        :key="prop"
        class="checkbox-control mb8"
      >
        <input
          type="checkbox"
          class="form-control"
          :checked="settings[prop]"
          @change="$store.commit(paneId + '/TOGGLE_SUMMARY', prop)"
        />
        <div></div>
        <span>{{ label }}</span>
      </label>
      <p class="text-muted mt4 mb0">
        Calcolati con almeno {{ minSeasons }} anni, escluso il periodo ancora in
        corso.
      </p>
    </div>
    <div class="form-group mb16">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="settings.showValues"
          @change="$store.commit(paneId + '/TOGGLE_SHOW_VALUES')"
        />
        <div></div>
        <span>Mostra i valori nelle celle</span>
      </label>
    </div>
    <heat-color-settings :paneId="paneId" />
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import HeatColorSettings from '../framework/HeatColorSettings.vue'
import { MONTHS_FULL, SEASONAL_MIN_SEASONS } from '../seasonality/constants'
import { METHOD_LABELS, METHOD_NOTES } from './constants'

@Component({
  name: 'MonthlyReturnsSettings',
  components: { HeatColorSettings },
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class MonthlyReturnsSettings extends Vue {
  paneId: string
  months = MONTHS_FULL
  methods = METHOD_LABELS
  methodNotes = METHOD_NOTES
  minSeasons = SEASONAL_MIN_SEASONS
  summaries = {
    showMean: 'Media per mese',
    showMedian: 'Mediana per mese',
    showUp: '% di anni in rialzo',
    showTotal: 'Totale della riga (prima → ultima quotazione)'
  }

  get settings() {
    return this.$store.state[this.paneId]
  }
}
</script>
