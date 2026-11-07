<template>
  <dropdown :value="value" @input="$emit('input', $event)">
    <div class="timeframe-dropdown">
      <button
        v-for="timeframe in timeframes"
        :key="timeframe.value"
        type="button"
        class="dropdown-item dropdown-item--space-between timeframe-option"
        @click="$store.dispatch(`${paneId}/setTimeframe`, timeframe.value)"
      >
        <span>{{ timeframe.label }}</span>
        <small class="text-muted ml8">{{ timeframe.title }}</small>
      </button>
    </div>
  </dropdown>
</template>

<script lang="ts">
import { AGRI_TIMEFRAMES } from '@/utils/helpers'

// agricultural prices are weekly: only the timeframes aggregated by
// aggr-server (no custom timeframe input)
export default {
  name: 'TimeframeDropdown',
  props: {
    paneId: {
      type: String,
      required: true
    },
    value: {
      type: HTMLButtonElement,
      default: null
    }
  },
  computed: {
    timeframes() {
      return AGRI_TIMEFRAMES
    }
  }
}
</script>
<style lang="scss" scoped>
.timeframe-dropdown {
  &__header {
    &.dropdown-item {
      padding: 0;
      background-color: var(--theme-background-150);
    }

    button {
      visibility: hidden;
      color: var(--theme-color-100);

      &:hover {
        color: var(--theme-color-base);
      }
    }

    &:hover {
      button {
        visibility: visible;
      }
    }
  }

  &__input {
    padding: 0.5rem;
  }
}

.dropdown-item {
  .icon-star {
    display: none;
    color: var(--theme-color-o50);

    &.icon-star-filled {
      display: block;
      color: var(--theme-buy-100);
    }
  }

  @media (hover: hover) and (pointer: fine) {
    &:hover {
      .icon-star {
        display: block;

        &:hover {
          color: var(--theme-color-base);
        }
      }
    }
  }

  @media (hover: none) and (pointer: coarse) {
    .icon-star {
      display: block;
    }
  }
}
</style>
