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
    <div class="form-group">
      <label>Righe per elenco (rialzi, ribassi)</label>
      <select
        class="form-control w-100"
        :value="settings.limit"
        @change="$store.commit(paneId + '/SET_LIMIT', +$event.target.value)"
      >
        <option :value="5">5</option>
        <option :value="10">10</option>
        <option :value="25">25</option>
        <option :value="0">Tutte</option>
      </select>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'

@Component({
  name: 'BulletinSettings',
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class BulletinSettings extends Vue {
  paneId: string

  get settings() {
    return this.$store.state[this.paneId]
  }
}
</script>
