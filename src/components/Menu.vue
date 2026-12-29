<template>
  <div id="menu" class="menu" :class="{ '-open': open }">
    <button
      class="menu__button btn"
      @click="$refs.menuDropdown.toggle($event.currentTarget)"
    >
      <i class="icon-menu"></i>
    </button>
    <dropdown ref="menuDropdown">
      <button
        type="button"
        class="dropdown-item dropdown-item--space-between"
        @click="$store.dispatch('app/showSearch')"
      >
        <span class="mr4">Search</span>
        <i class="icon-search"></i>
      </button>
      <button
        type="button"
        class="dropdown-item"
        @click.stop="$refs.panesDropdown.toggle($event.currentTarget)"
      >
        <i class="icon-dashboard -center mr8"></i>
        <span class="mr4">Pane</span>
        <i class="icon-plus mlauto"></i>
      </button>
      <dropdown
        ref="panesDropdown"
        @mousedown.native.stop
        @touchstart.native.stop
      >
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('chart')"
        >
          <div>
            <div>Chart</div>
            <div class="dropdown-item__subtitle">Live Chart</div>
          </div>
          <i class="icon-plus" />
        </button>
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('monthly-returns')"
        >
          <div>
            <div>Variazioni mensili</div>
            <div class="dropdown-item__subtitle">
              % prima → ultima settimana del mese, per anno
            </div>
          </div>
          <i class="icon-plus" />
        </button>
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('seasonality')"
        >
          <div>
            <div>Stagionalità</div>
            <div class="dropdown-item__subtitle">
              Prezzo per settimana dell’anno, stagioni sovrapposte
            </div>
          </div>
          <i class="icon-plus" />
        </button>
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('storage-analysis')"
        >
          <div>
            <div>Stoccaggio</div>
            <div class="dropdown-item__subtitle">
              Vendere alla consegna o stoccare: netto dei costi, per campagna
            </div>
          </div>
          <i class="icon-plus" />
        </button>
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('strategy')"
        >
          <div>
            <div>Strategia</div>
            <div class="dropdown-item__subtitle">
              Backtest di vendita con take profit e stop loss, per campagna
            </div>
          </div>
          <i class="icon-plus" />
        </button>
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('market-map')"
        >
          <div>
            <div>Mappa del listino</div>
            <div class="dropdown-item__subtitle">
              Variazioni a 1, 4, 13 e 52 settimane di un comparto
            </div>
          </div>
          <i class="icon-plus" />
        </button>
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('bulletin')"
        >
          <div>
            <div>Novità del bollettino</div>
            <div class="dropdown-item__subtitle">
              Rialzi, ribassi, rientri, uscite e revisioni
            </div>
          </div>
          <i class="icon-plus" />
        </button>
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('watchlist')"
        >
          <div>
            <div>Watchlist</div>
            <div class="dropdown-item__subtitle">
              Prodotti preferiti: ultimo prezzo e variazione
            </div>
          </div>
          <i class="icon-plus" />
        </button>
        <button
          class="dropdown-item dropdown-item--space-between"
          @click="addPane('website')"
        >
          <div>
            <div>Website</div>
            <div class="dropdown-item__subtitle">Embed website</div>
          </div>
          <i class="icon-plus" />
        </button>
      </dropdown>
      <button
        type="button"
        class="dropdown-item dropdown-item--space-between"
        @click="toggleFullscreen"
      >
        <span class="mr4">{{
          isFullscreen ? 'Exit\xa0fullscreen' : 'Go\xa0fullscreen'
        }}</span>
        <i class="icon-enlarge"></i>
      </button>
      <button
        type="button"
        class="dropdown-item dropdown-item--space-between"
        @click="showSettings"
      >
        <span class="mr4">Settings</span>
        <i class="icon-cog"></i>
      </button>
    </dropdown>
  </div>
</template>

<script lang="ts">
import dialogService from '@/services/dialogService'
import { PaneType } from '@/store/panes'
import { Component, Vue } from 'vue-property-decorator'
import SettingsDialog from './settings/SettingsDialog.vue'

@Component({
  name: 'Menu'
})
export default class Menu extends Vue {
  isFullscreen = false
  open = false

  mounted() {
    document.addEventListener(
      'webkitfullscreenchange',
      this.handleFullScreenChange
    )
    document.addEventListener('fullscreenchange', this.handleFullScreenChange)
  }

  showSettings() {
    dialogService.open(SettingsDialog)
  }

  async toggleFullscreen() {
    const doc = document as any
    const body = doc.body

    body.requestFullscreen =
      body.requestFullscreen ||
      body.webkitRequestFullscreen ||
      function () {
        return false
      }
    doc.cancelFullscreen =
      doc.exitFullscreen ||
      doc.webkitExitFullscreen ||
      doc.cancelFullScreen ||
      doc.webkitCancelFullScreen ||
      doc.mozCancelFullScreen ||
      function () {
        return false
      }

    if (this.isFullscreen) {
      doc.cancelFullscreen()
      this.isFullscreen = false
    } else {
      body.requestFullscreen()
      this.isFullscreen = true
    }
  }

  handleFullScreenChange() {
    if (
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement
    ) {
      this.isFullscreen = true
    } else {
      this.isFullscreen = false
    }
  }

  toggleMenu() {
    this.open = !this.open

    if (this.open) {
      this.isFullscreen =
        (document as any).webkitIsFullScreen || (document as any).mozFullScreen
          ? true
          : false
    }
  }

  addPane(type: PaneType) {
    this.$store.dispatch('panes/addPane', { type })
  }
}
</script>

<style lang="scss">
.menu {
  $self: &;
  position: fixed;
  bottom: 1.5rem;
  right: 1.5rem;
  z-index: 10;

  .menu__button {
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
    justify-content: center;
    background-color: var(--theme-background-100);
    color: var(--theme-buy-color);
    z-index: 1;
    position: relative;

    background-color: var(--theme-buy-50);
    border: 1px solid var(--theme-buy-base);

    &:hover {
      background-color: var(--theme-buy-base);
      border-color: var(--theme-buy-100);
    }
  }

  &.-open {
    #{$self}__button {
      background-color: var(--theme-buy-base);
      color: var(--theme-buy-color);
    }
  }
}
</style>
