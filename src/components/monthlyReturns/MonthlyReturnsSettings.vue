<template>
  <div>
    <div class="form-group mb16">
      <label>Prezzo di riferimento</label>
      <select
        class="form-control w-100"
        :value="priceField"
        @change="
          $store.commit(paneId + '/SET_PRICE_FIELD', $event.target.value)
        "
      >
        <option value="mid">Punto medio (min+max)/2 — calcolato</option>
        <option value="low">Prezzo minimo pubblicato</option>
        <option value="high">Prezzo massimo pubblicato</option>
      </select>
      <p class="text-muted mt4 mb0">
        Variazione % tra la prima e l’ultima rilevazione quotata di ogni mese.
        Se la borsa pubblica un solo valore tra minimo e massimo, si usa quello.
      </p>
    </div>
    <div class="form-group mb8">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="showValues"
          @change="$store.commit(paneId + '/TOGGLE_SHOW_VALUES')"
        />
        <div></div>
        <span>Mostra i valori nelle celle</span>
      </label>
    </div>
    <div class="form-group">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="scaleColors"
          @change="$store.commit(paneId + '/TOGGLE_SCALE_COLORS')"
        />
        <div></div>
        <span>Intensità del colore proporzionale alla variazione</span>
      </label>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'

@Component({
  name: 'MonthlyReturnsSettings',
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class MonthlyReturnsSettings extends Vue {
  paneId: string

  get priceField() {
    return this.$store.state[this.paneId].priceField
  }

  get showValues() {
    return this.$store.state[this.paneId].showValues
  }

  get scaleColors() {
    return this.$store.state[this.paneId].scaleColors
  }
}
</script>
