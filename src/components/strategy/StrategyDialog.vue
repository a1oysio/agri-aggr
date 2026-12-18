<template>
  <Dialog
    @clickOutside="close"
    class="pane-dialog"
    @mousedown="clickOutsideClose = false"
    @mouseup="clickOutsideClose = true"
  >
    <template v-slot:header>
      <div
        class="dialog__title -editable"
        @dblclick="renamePane"
        v-text="name"
      ></div>
      <div class="column -center"></div>
    </template>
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
    <div v-if="market" class="form-group">
      <label>Condizioni di stoccaggio del prodotto</label>
      <storage-terms-form :market="market" />
    </div>
  </Dialog>
</template>

<script>
import DialogMixin from '../../mixins/dialogMixin'
import PaneDialogMixin from '../../mixins/paneDialogMixin'
import StorageTermsForm from '../storageAnalysis/StorageTermsForm.vue'
import { isAgriMarket } from '@/services/productsService'

export default {
  components: { StorageTermsForm },
  mixins: [DialogMixin, PaneDialogMixin],
  computed: {
    settings() {
      return this.$store.state[this.paneId]
    },
    market() {
      const pane = this.$store.state.panes.panes[this.paneId]
      return (pane.markets || []).find(isAgriMarket) || null
    }
  }
}
</script>
