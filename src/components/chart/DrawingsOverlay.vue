<template>
  <div class="chart-overlay__panel drawings-overlay">
    <div class="chart-overlay__content pane-overlay" v-if="open">
      <div
        v-for="drawing of drawings"
        :key="drawing.id"
        class="drawings-overlay__item"
        :class="{ '-selected': drawing.id === selectedId }"
      >
        <div class="drawings-overlay__row">
          <button type="button" class="btn -text" @click="select(drawing.id)">
            {{ describe(drawing) }}
          </button>
          <button
            type="button"
            class="btn -text"
            title="Elimina"
            @click="remove(drawing.id)"
          >
            <i class="icon-trash"></i>
          </button>
        </div>
        <div v-if="drawing.id === selectedId" class="drawings-overlay__row">
          <color-picker-control
            :value="drawing.color"
            label="Colore"
            @input="update(drawing.id, { color: $event })"
          />
          <select
            class="form-control"
            aria-label="Spessore"
            :value="drawing.width"
            @change="update(drawing.id, { width: +$event.target.value })"
          >
            <option v-for="n of 4" :key="n" :value="n">{{ n }} px</option>
          </select>
          <select
            class="form-control"
            aria-label="Tratto"
            :value="drawing.dash"
            @change="update(drawing.id, { dash: $event.target.value })"
          >
            <option value="solid">continuo</option>
            <option value="dashed">tratteggiato</option>
            <option value="dotted">punteggiato</option>
          </select>
        </div>
      </div>
    </div>
    <div class="chart-overlay__content pane-overlay" v-if="menu">
      <button type="button" class="btn -text" @click="start('hline')">
        Linea orizzontale
      </button>
      <button type="button" class="btn -text" @click="start('rect')">
        Rettangolo
      </button>
    </div>
    <div class="chart-overlay__content pane-overlay" v-if="hint">
      {{ hint }}
    </div>
    <div class="chart-overlay__head pane-overlay" @click="open = !open">
      <span class="chart-overlay__title">{{ label }}</span>
      <button
        type="button"
        class="btn badge -text"
        title="Aggiungi disegno"
        @click.stop="menu = !menu"
      >
        <i class="icon-plus"></i>
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import Vue from 'vue'
import Component from 'vue-class-component'

import ColorPickerControl from '@/components/framework/picker/ColorPickerControl.vue'
import { formatMarketPrice } from '@/services/productsService'
import { Drawing, DrawingType } from '@/utils/drawings'
import ui from './drawingsUi'

@Component({
  name: 'DrawingsOverlay',
  components: { ColorPickerControl },
  props: {
    paneId: {
      type: String,
      required: true
    }
  },
  watch: {
    selectedId(id) {
      if (id) {
        this.open = true
      }
    }
  }
})
export default class DrawingsOverlay extends Vue {
  private paneId: string

  open = false
  menu = false

  get market(): string {
    return this.$store.state.panes.panes[this.paneId].markets[0]
  }

  get drawings(): Drawing[] {
    return this.$store.state.drawings.byMarket[this.market] || []
  }

  get selectedId() {
    return ui.selected && ui.selected.paneId === this.paneId
      ? ui.selected.id
      : null
  }

  get label() {
    const count = this.drawings.length

    return `${count} disegn${count === 1 ? 'o' : 'i'}`
  }

  get hint() {
    if (!ui.tool || ui.tool.paneId !== this.paneId) {
      return null
    }

    return ui.tool.type === 'hline'
      ? 'Clicca sul grafico per posare la linea (Esc annulla)'
      : 'Primo click: angolo; secondo click: conferma (Esc annulla)'
  }

  describe(drawing: Drawing) {
    const format = price => formatMarketPrice(price, this.market)

    if (drawing.type === 'hline') {
      return `Linea ${format(drawing.price)}`
    }

    const [low, high] = [drawing.price, drawing.price2].sort((a, b) => a - b)

    return `Rettangolo ${format(low)} – ${format(high)}`
  }

  start(type: DrawingType) {
    this.menu = false

    if (!this.market) {
      return this.$store.dispatch('app/showNotice', {
        title: 'Scegli prima un prodotto',
        type: 'error'
      })
    }

    ui.selected = null
    ui.tool = { paneId: this.paneId, type }
  }

  select(id: string) {
    ui.selected = this.selectedId === id ? null : { paneId: this.paneId, id }
  }

  update(id: string, changes: Partial<Drawing>) {
    this.$store.commit('drawings/UPDATE_DRAWING', {
      market: this.market,
      id,
      changes
    })
  }

  remove(id: string) {
    this.$store.commit('drawings/REMOVE_DRAWING', { market: this.market, id })

    if (this.selectedId === id) {
      ui.selected = null
    }
  }
}
</script>

<style lang="scss">
.drawings-overlay {
  &__item.-selected {
    background-color: var(--theme-color-o20);
  }

  &__row {
    display: flex;
    align-items: center;
    gap: 0.25em;

    select {
      width: auto;
      padding: 0.125em;
      font-size: 0.875em;
    }
  }
}

.chart__container.-drawing-hover * {
  cursor: var(--drawing-cursor) !important;
}
</style>
