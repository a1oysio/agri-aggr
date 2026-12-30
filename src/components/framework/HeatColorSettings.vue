<template>
  <div>
    <div class="form-group mb16">
      <label>Colori</label>
      <div class="heat-colors">
        <color-picker-control
          :value="settings.upColor || $store.state.settings.buyColor"
          label="Rialzo"
          @input="setColors($event, settings.downColor)"
        ></color-picker-control>
        <span>Rialzo</span>
        <color-picker-control
          :value="settings.downColor || $store.state.settings.sellColor"
          label="Ribasso"
          @input="setColors(settings.upColor, $event)"
        ></color-picker-control>
        <span>Ribasso</span>
        <button
          v-if="settings.upColor || settings.downColor"
          type="button"
          class="btn -text -small"
          @click="setColors('', '')"
        >
          Usa i colori del tema
        </button>
      </div>
    </div>
    <div class="form-group mb8">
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
    <div v-if="settings.scaleColors" class="form-group">
      <label>Colore pieno da</label>
      <div class="heat-colors">
        <select
          class="form-control"
          :value="settings.capMode"
          @change="$store.commit(paneId + '/SET_CAP_MODE', $event.target.value)"
        >
          <option value="p95">95° percentile delle variazioni</option>
          <option value="max">Variazione massima</option>
          <option value="manual">Valore fisso</option>
        </select>
        <template v-if="settings.capMode === 'manual'">
          ±
          <input
            type="number"
            min="0.1"
            step="0.5"
            class="form-control heat-colors__cap"
            aria-label="Variazione % a colore pieno"
            :value="settings.capManual"
            @change="
              $store.commit(paneId + '/SET_CAP_MANUAL', $event.target.value)
            "
          />
          %
        </template>
      </div>
      <p class="text-muted mt4 mb0">
        Cambia solo l’intensità del colore, mai il numero. Con il 95° percentile
        pochi valori estremi non sbiadiscono tutti gli altri.
      </p>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import ColorPickerControl from './picker/ColorPickerControl.vue'

@Component({
  name: 'HeatColorSettings',
  components: { ColorPickerControl },
  props: {
    paneId: {
      type: String,
      required: true
    }
  }
})
export default class HeatColorSettings extends Vue {
  paneId: string

  get settings() {
    return this.$store.state[this.paneId]
  }

  setColors(upColor: string, downColor: string) {
    this.$store.commit(this.paneId + '/SET_HEAT_COLORS', { upColor, downColor })
  }
}
</script>

<style lang="scss" scoped>
.heat-colors {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;

  &__cap {
    width: 5.5em;
  }
}
</style>
