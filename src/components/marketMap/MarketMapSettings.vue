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
      <p class="text-muted mt4 mb0">
        Variazione % tra l’ultima quotazione e quella della stessa settimana ISO
        di N settimane prima. Se quella settimana non è quotata la cella resta
        vuota: non si usa una settimana vicina.
      </p>
    </div>
    <div class="form-group mb16">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="settings.onlyLatest"
          @change="$store.commit(paneId + '/TOGGLE_ONLY_LATEST')"
        />
        <div></div>
        <span>Solo i prodotti quotati nell’ultimo listino</span>
      </label>
    </div>
    <div class="form-group mb16">
      <label>Periodi (settimane)</label>
      <div class="market-map-lags">
        <label
          v-for="weeks of lagChoices"
          :key="weeks"
          class="checkbox-control"
        >
          <input
            type="checkbox"
            class="form-control"
            :checked="settings.lags[weeks]"
            :disabled="isOnlyLag(weeks)"
            @change="$store.commit(paneId + '/TOGGLE_LAG', weeks)"
          />
          <div></div>
          <span>{{ weeks }}</span>
        </label>
      </div>
    </div>
    <heat-color-settings :paneId="paneId" />
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import { MAP_LAG_CHOICES } from '@/utils/agriAnalysis'
import HeatColorSettings from '../framework/HeatColorSettings.vue'

@Component({
  name: 'MarketMapSettings',
  components: { HeatColorSettings },
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class MarketMapSettings extends Vue {
  paneId: string
  lagChoices = MAP_LAG_CHOICES

  get settings() {
    return this.$store.state[this.paneId]
  }

  isOnlyLag(weeks: number) {
    const { lags } = this.settings

    return lags[weeks] && MAP_LAG_CHOICES.filter(w => lags[w]).length === 1
  }
}
</script>

<style lang="scss" scoped>
.market-map-lags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
}
</style>
