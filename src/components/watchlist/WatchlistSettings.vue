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
    <div class="form-group mt16">
      <label>Altre colonne</label>
      <label
        v-for="(label, column) of optionalColumns"
        :key="column"
        class="checkbox-control mb8"
      >
        <input
          type="checkbox"
          class="form-control"
          :checked="$store.state[paneId].columns[column]"
          @change="$store.commit(paneId + '/TOGGLE_COLUMN', column)"
        />
        <div></div>
        <span>{{ label }}</span>
      </label>
      <p class="text-muted mt4 mb0">
        4 e 52 settimane: confronto con la stessa settimana ISO di allora. Se
        non era quotata la cella è vuota.
      </p>
    </div>
    <div class="form-group mt16">
      <label class="checkbox-control">
        <input
          type="checkbox"
          class="form-control"
          :checked="animateRows"
          @change="$store.commit(paneId + '/TOGGLE_ANIMATE_ROWS')"
        />
        <div></div>
        <span>Sfondo animato per fasce di variazione</span>
      </label>
      <p class="text-muted mt4 mb8">
        Fascia = variazione % rispetto alla quotazione precedente (in valore
        assoluto, arrotondata come mostrata). Vale la fascia più alta raggiunta.
        Nessuno sfondo sui prodotti non quotati o fermi da più di 21 giorni.
      </p>
      <table v-if="animateRows" class="watchlist-bands">
        <thead>
          <tr>
            <th>Da ±%</th>
            <th>Rialzo</th>
            <th>Ribasso</th>
            <th>Effetto</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="band of sortedBands" :key="band.id">
            <td>
              <input
                type="number"
                min="0"
                step="0.1"
                class="form-control watchlist-bands__pct"
                :value="band.minPct"
                @change="update(band.id, 'minPct', $event.target.value)"
              />
            </td>
            <td>
              <color-picker-control
                :value="band.upColor"
                @input="update(band.id, 'upColor', $event)"
              ></color-picker-control>
            </td>
            <td>
              <color-picker-control
                :value="band.downColor"
                @input="update(band.id, 'downColor', $event)"
              ></color-picker-control>
            </td>
            <td>
              <select
                class="form-control"
                :value="band.effect"
                @change="update(band.id, 'effect', $event.target.value)"
              >
                <option
                  v-for="(label, effect) in effects"
                  :key="effect"
                  :value="effect"
                >
                  {{ label }}
                </option>
              </select>
            </td>
            <td>
              <button
                type="button"
                class="btn -text -small"
                title="Rimuovi fascia"
                v-tippy
                @click="$store.commit(paneId + '/REMOVE_BAND', band.id)"
              >
                <i class="icon-cross"></i>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <button
        v-if="animateRows"
        type="button"
        class="btn -text -small mt8"
        @click="$store.commit(paneId + '/ADD_BAND')"
      >
        <i class="icon-plus mr4"></i> Aggiungi fascia
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import ColorPickerControl from '../framework/picker/ColorPickerControl.vue'
import { ChangeBand } from '@/utils/agriAnalysis'

@Component({
  name: 'WatchlistSettings',
  components: { ColorPickerControl },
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

  optionalColumns = {
    unit: 'Unità di misura',
    w4: 'Variazione % a 4 settimane',
    w52: 'Variazione % a 52 settimane',
    date: 'Data dell’ultima quotazione'
  }

  effects = {
    none: 'Tinta fissa',
    pulse: 'Pulsazione',
    wave: 'Onda',
    shimmer: 'Riflesso',
    flash: 'Lampeggio'
  }

  get animateRows() {
    return this.$store.state[this.paneId].animateRows
  }

  get sortedBands(): ChangeBand[] {
    return this.$store.state[this.paneId].bands
      .slice()
      .sort((a, b) => a.minPct - b.minPct)
  }

  update(id: string, prop: string, value) {
    this.$store.commit(this.paneId + '/UPDATE_BAND', { id, prop, value })
  }
}
</script>

<style lang="scss" scoped>
.watchlist-bands {
  width: 100%;
  border-collapse: collapse;

  th {
    font-weight: normal;
    text-align: left;
    color: var(--theme-color-o75);
    padding: 0 0.25rem 0.25rem 0;
  }

  td {
    padding: 0.125rem 0.25rem 0.125rem 0;
    vertical-align: middle;
  }

  &__pct {
    width: 5em;
  }
}
</style>
