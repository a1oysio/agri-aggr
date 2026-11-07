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
        1, 4, 13 e 52 settimane prima. Se quella settimana non è quotata la
        cella resta vuota: non si usa una settimana vicina.
      </p>
    </div>
    <div class="form-group mb8">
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
    <div class="form-group">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="settings.scaleColors"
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
  name: 'MarketMapSettings',
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class MarketMapSettings extends Vue {
  paneId: string

  get settings() {
    return this.$store.state[this.paneId]
  }
}
</script>
