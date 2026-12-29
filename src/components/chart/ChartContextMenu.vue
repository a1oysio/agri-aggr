<template>
  <dropdown v-model="value">
    <button
      @click="$emit('cmd', ['toggleTimeframeDropdown', $event])"
      class="dropdown-item -arrow"
    >
      {{ timeframeForHuman }}
    </button>
    <button @click="$store.dispatch('app/showSearch')" class="dropdown-item">
      <i class="icon-search"></i>
      <span>Search</span>
    </button>
    <button
      @click="$emit('cmd', ['takeScreenshot', $event])"
      class="dropdown-item"
    >
      <i class="icon-add-photo"></i>
      <span>Snapshot</span>
    </button>
    <button @click="$emit('cmd', ['flipChart'])" class="dropdown-item">
      <i class="icon-flip"></i>
      <span>Flip</span>
    </button>
    <!-- alerts need a push server: none can be created, old ones removed -->
    <template v-if="price && alert">
      <div class="dropdown-divider" :data-label="`@${priceFormatted}`"></div>
      <button @click="removeAlert" class="dropdown-item">
        <i class="icon-cross"></i>
        <span>Remove</span>
      </button>
    </template>
  </dropdown>
</template>

<script lang="ts">
import { getTimeframeForHuman } from '@/utils/helpers'
import { formatMarketPrice } from '@/services/productsService'
import alertService from '@/services/alertService'

export default {
  name: 'ChartContextMenu',
  props: {
    value: {
      type: Object,
      default: null
    },
    paneId: {
      type: String,
      required: true
    },
    timeframe: {
      type: String,
      required: true
    },
    market: {
      type: String,
      required: true
    },
    getPrice: {
      type: Function,
      default: null
    },
    price: {
      type: Number,
      default: null
    },
    timestamp: {
      type: Number,
      default: null
    },
    alert: {
      type: Object,
      default: null
    }
  },
  computed: {
    timeframeForHuman() {
      if (!this.value) {
        return null
      }

      return getTimeframeForHuman(this.timeframe)
    },
    priceFormatted() {
      return +formatMarketPrice(this.price, this.market)
    }
  },
  methods: {
    removeAlert() {
      alertService.removeAlert(this.alert)
    }
  }
}
</script>
