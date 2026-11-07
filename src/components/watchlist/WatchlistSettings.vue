<template>
  <div>
    <div class="form-group mb16">
      <label>Prezzo mostrato</label>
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
        Variazioni rispetto alla quotazione precedente di mercato: le settimane
        non quotate sono saltate. Se la borsa pubblica un solo valore tra minimo
        e massimo, si usa quello.
      </p>
    </div>
    <div class="form-group mb8">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="showCategory"
          @change="$store.commit(paneId + '/TOGGLE_SHOW_CATEGORY')"
        />
        <div></div>
        <span>Mostra la categoria sotto il nome</span>
      </label>
    </div>
    <div class="form-group">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="showBorsa"
          @change="$store.commit(paneId + '/TOGGLE_SHOW_BORSA')"
        />
        <div></div>
        <span>Mostra la borsa (VR, BO)</span>
      </label>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'

@Component({
  name: 'WatchlistSettings',
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class WatchlistSettings extends Vue {
  paneId: string

  get priceField() {
    return this.$store.state[this.paneId].priceField
  }

  get showCategory() {
    return this.$store.state[this.paneId].showCategory
  }

  get showBorsa() {
    return this.$store.state[this.paneId].showBorsa
  }
}
</script>
