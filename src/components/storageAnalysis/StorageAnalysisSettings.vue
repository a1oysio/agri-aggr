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
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="settings.showCampaigns"
          @change="$store.commit(paneId + '/TOGGLE_CAMPAIGNS')"
        />
        <div></div>
        <span>Mostra una linea per ogni campagna passata</span>
      </label>
    </div>
    <div v-if="market" class="form-group">
      <label>Condizioni di stoccaggio del prodotto</label>
      <storage-terms-form :market="market" />
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import { isAgriMarket } from '@/services/productsService'
import StorageTermsForm from './StorageTermsForm.vue'

@Component({
  name: 'StorageAnalysisSettings',
  components: { StorageTermsForm },
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class StorageAnalysisSettings extends Vue {
  paneId: string

  get settings() {
    return this.$store.state[this.paneId]
  }

  get market() {
    const pane = this.$store.state.panes.panes[this.paneId]
    return (pane.markets || []).find(isAgriMarket) || null
  }
}
</script>
