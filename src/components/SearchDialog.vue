<template>
  <Dialog ref="dialog" class="search-dialog" size="wide" @clickOutside="hide">
    <template v-slot:header>
      <div class="dialog__title">
        Scegli prodotto
        <template v-if="targetPaneId">
          →
          <code class="-filled -green">
            <span>{{ paneName }}</span>
          </code>
        </template>
      </div>
    </template>

    <div class="search-dialog__filters">
      <input
        ref="input"
        type="text"
        class="form-control search-dialog__query"
        placeholder="Cerca per nome, categoria o codice…"
        v-model="query"
        @keydown.enter.prevent="submit"
      />
      <select class="form-control" v-model="borsa">
        <option value="">Tutte le borse</option>
        <option v-for="b of borse" :key="b.id" :value="b.id">
          {{ b.label }}
        </option>
      </select>
      <select class="form-control" v-model="group">
        <option value="">Tutti i comparti</option>
        <option v-for="g of groups" :key="g" :value="g">{{ g }}</option>
      </select>
      <select class="form-control" v-model="unit">
        <option value="">Tutte le unità</option>
        <option v-for="u of units" :key="u" :value="u">{{ u }}</option>
      </select>
      <label class="checkbox-control">
        <input type="checkbox" class="form-control" v-model="onlyRecent" />
        <div></div>
        <span>Solo quotati di recente</span>
      </label>
    </div>

    <p v-if="status === 'error'" class="search-dialog__error">
      Catalogo non disponibile ({{ error }}). Controlla la connessione e
      ricarica la pagina.<button class="btn -text -small" @click="reload">
        Riprova
      </button>
    </p>
    <p v-else-if="status === 'loading'" class="text-muted">
      Caricamento catalogo…
    </p>

    <p v-if="singleSelection" class="text-muted search-dialog__hint">
      Questo panel mostra un solo prodotto: i prezzi di prodotti diversi non
      vengono mai mediati né sommati.
    </p>

    <div class="search-dialog__results">
      <table class="table">
        <thead>
          <tr>
            <th></th>
            <th>Prodotto</th>
            <th>Categoria</th>
            <th>Unità</th>
            <th>Periodo</th>
            <th title="Rilevazioni con almeno un prezzo / rilevazioni totali">
              Quotate
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="product of visibleResults"
            :key="product.market"
            :class="{ '-selected': selection.indexOf(product.market) !== -1 }"
            :title="product.category_path"
            @click="toggleMarket(product.market)"
            @dblclick="selectAndSubmit(product.market)"
          >
            <td>
              <code class="-filled">{{ borsaShort(product.borsa) }}</code>
            </td>
            <td>
              {{ product.name }}
              <small class="text-muted">#{{ product.code }}</small>
            </td>
            <td class="text-muted">{{ product.category }}</td>
            <td>
              <code>{{ product.unit }}</code>
            </td>
            <td class="text-nowrap">
              {{ formatDate(product.first) }} – {{ formatDate(product.last) }}
            </td>
            <td class="text-nowrap">
              {{ product.n_quoted }} / {{ product.n }}
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="results.length > visibleResults.length" class="text-muted">
        Mostrati {{ visibleResults.length }} di {{ results.length }} prodotti:
        restringi la ricerca.
      </p>
      <p v-else-if="status === 'ready' && !results.length" class="text-muted">
        Nessun prodotto trovato.
      </p>
    </div>

    <template v-slot:footer>
      <div class="search-dialog__selection mrauto">
        <span v-if="!selection.length" class="text-muted"
          >Nessun prodotto selezionato</span
        >
        <code
          v-for="market of selection"
          :key="market"
          class="-filled mr4"
          @click="toggleMarket(market)"
          v-tippy
          title="Rimuovi"
        >
          {{ productLabel(market) }} <i class="icon-cross -small"></i>
        </code>
        <p v-if="mixedUnits" class="search-dialog__error">
          Unità diverse ({{ selectedUnits.join(', ') }}): non si possono
          combinare prodotti con unità diverse.
        </p>
      </div>
      <button type="button" class="btn -text" @click="hide">Annulla</button>
      <button
        type="button"
        class="btn -green ml8 -large"
        :disabled="!canSubmit"
        @click="submit"
      >
        Conferma
      </button>
    </template>
  </Dialog>
</template>

<script lang="ts">
import DialogMixin from '@/mixins/dialogMixin'
import { AgriProduct } from '@/store/agri'
import { isExchangeLocked } from '@/store/exchanges'

const MAX_RESULTS = 200
// "recent" = quoted in the last ~8 weeks
const RECENT_DAYS = 60

// search aid only: the listini use different words for the same commodity
const SYNONYMS = [
  ['mais', 'granturco', 'granoturco'],
  ['grano', 'frumento'],
  ['soia', 'soja']
]

function expandWord(word: string): string[] {
  const group = SYNONYMS.find(words => words.indexOf(word) !== -1)

  return group || [word]
}

function normalize(text: string) {
  return (text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

export default {
  mixins: [DialogMixin],
  props: {
    paneId: {
      required: false
    },
    pristine: {
      type: Boolean,
      default: false
    },
    input: {
      type: String,
      default: null
    }
  },
  data: () => ({
    query: '',
    borsa: '',
    group: '',
    unit: '',
    onlyRecent: false,
    selection: [] as string[],
    targetPaneId: null as string
  }),
  computed: {
    status() {
      return this.$store.state.agri.status
    },
    error() {
      return this.$store.state.agri.error
    },
    paneName() {
      return this.$store.getters['panes/getName'](this.targetPaneId)
    },
    singleSelection() {
      // panes showing one product (never averaged with another one)
      return (
        this.targetPaneId &&
        [
          'chart',
          'monthly-returns',
          'seasonality',
          'storage-analysis',
          'strategy'
        ].indexOf(this.$store.state.panes.panes[this.targetPaneId].type) !== -1
      )
    },
    enabledBorse(): string[] {
      return this.$store.getters['exchanges/getExchanges'].filter(
        id => !isExchangeLocked(id) && !this.$store.state.exchanges[id].disabled
      )
    },
    borse() {
      return this.enabledBorse.map(id => {
        const meta = this.$store.state.agri.meta[id.toLowerCase()]
        return {
          id: id.toLowerCase(),
          label: meta ? meta.exchange.name : id
        }
      })
    },
    products(): AgriProduct[] {
      const enabled = this.enabledBorse.map(id => id.toLowerCase())

      return (Object.values(this.$store.state.agri.products) as AgriProduct[])
        .filter(product => enabled.indexOf(product.borsa) !== -1)
        .sort((a, b) => a.name.localeCompare(b.name, 'it'))
    },
    productsOfBorsa(): AgriProduct[] {
      return this.borsa
        ? this.products.filter(product => product.borsa === this.borsa)
        : this.products
    },
    groups(): string[] {
      return this.productsOfBorsa
        .map(product => product.group)
        .filter((g, i, a) => a.indexOf(g) === i)
        .sort((a, b) => a.localeCompare(b, 'it'))
    },
    units(): string[] {
      return this.productsOfBorsa
        .filter(product => !this.group || product.group === this.group)
        .map(product => product.unit)
        .filter((u, i, a) => a.indexOf(u) === i)
        .sort()
    },
    results(): AgriProduct[] {
      const words = normalize(this.query).split(/\s+/).filter(Boolean)
      const recentLimit = new Date(Date.now() - RECENT_DAYS * 86400000)
        .toISOString()
        .slice(0, 10)

      return this.productsOfBorsa.filter(product => {
        if (this.group && product.group !== this.group) {
          return false
        }

        if (this.unit && product.unit !== this.unit) {
          return false
        }

        if (this.onlyRecent && product.last < recentLimit) {
          return false
        }

        if (!words.length) {
          return true
        }

        const haystack = normalize(
          `${product.name} ${product.category_path} #${product.code}`
        )

        return words.every(word =>
          expandWord(word).some(synonym => haystack.indexOf(synonym) !== -1)
        )
      })
    },
    visibleResults(): AgriProduct[] {
      return this.results.slice(0, MAX_RESULTS)
    },
    selectedUnits(): string[] {
      return this.$store.getters['agri/getUnits'](this.selection)
    },
    mixedUnits() {
      // a watchlist shows every product on its own row: nothing is combined
      return this.selectedUnits.length > 1 && !this.allowsMixedUnits
    },
    allowsMixedUnits() {
      return (
        this.targetPaneId &&
        this.$store.state.panes.panes[this.targetPaneId].type === 'watchlist'
      )
    },
    canSubmit() {
      return (
        this.targetPaneId &&
        this.selection.length > 0 &&
        !this.mixedUnits &&
        (!this.singleSelection || this.selection.length === 1)
      )
    }
  },
  watch: {
    '$store.state.app.showSearch': function (value) {
      if (!value) {
        this.close(false)
      }
    },
    borsa() {
      if (this.groups.indexOf(this.group) === -1) {
        this.group = ''
      }
    },
    group() {
      if (this.unit && this.units.indexOf(this.unit) === -1) {
        this.unit = ''
      }
    }
  },
  created() {
    this.targetPaneId = this.resolveTargetPane()

    if (this.input) {
      this.query = this.input
    }

    if (this.targetPaneId && !this.pristine) {
      this.selection = this.$store.state.panes.panes[
        this.targetPaneId
      ].markets.filter(market => this.$store.state.agri.products[market])
    }
  },
  mounted() {
    this.$nextTick(() => this.$refs.input && this.$refs.input.focus())
  },
  methods: {
    resolveTargetPane() {
      const panes = this.$store.state.panes.panes

      if (this.paneId && panes[this.paneId]) {
        return this.paneId
      }

      const focused = this.$store.state.app.focusedPaneId

      if (focused && panes[focused]) {
        return focused
      }

      return (
        Object.keys(panes).find(id => panes[id].type === 'chart') ||
        Object.keys(panes)[0] ||
        null
      )
    },
    reload() {
      this.$store.dispatch('agri/load')
    },
    borsaShort(borsa: string) {
      const meta = this.$store.state.agri.meta[borsa]
      return (meta && meta.meta.exchange_code) || borsa
    },
    formatDate(date: string) {
      if (!date) {
        return '—'
      }

      const [y, m, d] = date.split('-')
      return `${d}/${m}/${y}`
    },
    productLabel(market: string) {
      const product = this.$store.state.agri.products[market]

      return product ? `${product.name} (${product.unit})` : market
    },
    toggleMarket(market: string) {
      const index = this.selection.indexOf(market)

      if (index !== -1) {
        this.selection.splice(index, 1)
      } else if (this.singleSelection) {
        this.selection = [market]
      } else {
        this.selection.push(market)
      }
    },
    selectAndSubmit(market: string) {
      if (this.selection.indexOf(market) === -1) {
        this.toggleMarket(market)
      }

      this.submit()
    },
    async submit() {
      if (!this.canSubmit) {
        return
      }

      await this.$store.dispatch('panes/setMarketsForPane', {
        id: this.targetPaneId,
        markets: this.selection
      })

      this.hide()
    },
    hide() {
      this.$store.dispatch('app/hideSearch')
    }
  }
}
</script>

<style lang="scss">
.search-dialog {
  .dialog__content {
    width: 960px;
    max-width: 100%;
  }

  &__filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin-bottom: 0.75rem;

    select.form-control {
      max-width: 16rem;
    }
  }

  &__query {
    flex: 1 1 100%;
    font-size: 1.125rem;
  }

  &__hint {
    margin: 0 0 0.5rem;
  }

  &__error {
    color: var(--theme-sell-base);
    margin: 0.25rem 0;
  }

  &__results {
    max-height: 55vh;
    overflow: auto;

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th {
      text-align: left;
      position: sticky;
      top: 0;
      background-color: var(--theme-background-base);
      padding: 0.25rem 0.5rem;
    }

    td {
      padding: 0.25rem 0.5rem;
      vertical-align: top;
    }

    tbody tr {
      cursor: pointer;

      &:hover {
        background-color: var(--theme-background-100);
      }

      &.-selected {
        background-color: var(--theme-buy-base);
        color: var(--theme-buy-color);

        .text-muted {
          color: inherit;
        }
      }
    }
  }

  &__selection {
    code {
      cursor: pointer;
    }
  }

  .text-nowrap {
    white-space: nowrap;
  }
}
</style>
