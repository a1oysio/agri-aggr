import { ActionTree, GetterTree, Module, MutationTree } from 'vuex'
import { isAgriExchange } from '@/services/productsService'
import {
  DEFAULT_AGRI_DATA_URL,
  borsaFolder,
  fetchAgriMeta,
  getAgriBorse,
  getAgriDataset,
  hasAgriDataset,
  httpFetchText,
  loadAgriDataset,
  setAgriDataset
} from '@/services/agriData'
import { ModulesState } from '.'

/**
 * Shared agricultural data read in the browser from the SPAI CSV
 * (services/agriData.ts).
 * Not persisted in the workspace.
 */

export interface AgriProduct {
  market: string // BORSA:code
  borsa: string // verona | bologna
  code: string
  name: string
  group: string // 1st level of category_path
  category: string // last level of category_path
  category_path: string
  unit: string
  first: string
  last: string
  n: number // rows in the CSV (quoted or not)
  n_quoted: number // rows with at least one price
}

export interface AgriExchangeMeta {
  meta: {
    generated_at: string
    last_issue_number: number
    first_date: string
    last_date: string
    [key: string]: any
  }
  exchange: {
    name: string
    publisher?: string
    source_url?: string
    license?: string
    notes?: string[]
    [key: string]: any
  }
  has_revisions: boolean
  has_averages: boolean
}

export interface AgriState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string | null
  products: { [market: string]: AgriProduct }
  meta: { [borsa: string]: AgriExchangeMeta }
}

const state = {
  status: 'idle',
  error: null,
  products: {},
  meta: {}
} as AgriState

export interface AgriSeries {
  market: string
  name: string
  unit: string
  kind: 'prices' | 'averages'
  points: [string, number | null, number | null][]
}

const fetchText = httpFetchText(
  import.meta.env.VITE_APP_AGRI_DATA_URL || DEFAULT_AGRI_DATA_URL
)

// the actions stay async, as when they called the server
const fromDataset = <T>(read: (dataset) => T): Promise<T> =>
  new Promise<T>(resolve => resolve(read(getAgriDataset())))

/** borse turned on, or shown by a pane anyway */
function wantedBorse(rootState: ModulesState) {
  const used = Object.values(rootState.panes.panes).flatMap(pane =>
    (pane.markets || []).map(market => market.split(':')[0])
  )

  return getAgriBorse().filter(borsa => {
    const id = borsa.toUpperCase()
    return !rootState.exchanges[id].disabled || used.includes(id)
  })
}

const getters = {
  getProduct: state => (market: string) => state.products[market] || null,
  getUnit: state => (market: string) =>
    state.products[market] ? state.products[market].unit : null,
  /**
   * Units of the given markets (rule: never combine different units)
   */
  getUnits: state => (markets: string[]) =>
    markets
      .filter(market => isAgriExchange(market.split(':')[0]))
      .map(market =>
        state.products[market] ? state.products[market].unit : 'unknown'
      )
      .filter((unit, index, units) => units.indexOf(unit) === index)
} as GetterTree<AgriState, ModulesState>

// the dataset is updated once a day: check meta.json generated_at every 30 min
const META_CHECK_INTERVAL = 1000 * 60 * 30

export type AgriLatest = {
  [market: string]: {
    last: [string, number | null, number | null] | null
    previous: [string, number | null, number | null] | null
  }
}

const actions = {
  async boot({ dispatch }) {
    await dispatch('load')

    setInterval(() => dispatch('checkForUpdates'), META_CHECK_INTERVAL)
  },
  /**
   * Reload the borse whose meta.json generated_at changed, or never loaded
   */
  async checkForUpdates({ state, rootState, dispatch }) {
    const borse = wantedBorse(rootState)
    const metas = await Promise.all(
      borse.map(borsa =>
        fetchAgriMeta(fetchText, borsa).catch(error => {
          console.warn('[agri] meta check failed', error.message)
          return null
        })
      )
    )
    const changed = borse.filter(
      (borsa, index) =>
        !state.meta[borsa] ||
        (metas[index] &&
          state.meta[borsa].meta.generated_at !== metas[index].generated_at)
    )

    if (changed.length) {
      await dispatch('load', changed)
    }
  },
  /**
   * Last two quoted observations of each market (/agri/latest)
   */
  fetchLatest(_context, markets: string[]): Promise<AgriLatest> {
    return fromDataset(dataset => dataset.latest(markets))
  },
  /**
   * Rows of the last `weeks` weeks before the last quotation of each market
   * (/agri/recent)
   */
  fetchRecent(
    _context,
    { markets, weeks = 53 }: { markets: string[]; weeks?: number }
  ): Promise<{ [market: string]: [string, number | null, number | null][] }> {
    return fromDataset(dataset => dataset.recent(markets, weeks))
  },
  /**
   * One bulletin (ISO week) vs the previous one (/agri/bulletin/:borsa)
   */
  fetchBulletin(_context, { borsa, date }: { borsa: string; date?: string }) {
    return fromDataset(dataset => dataset.bulletin(borsa, date || undefined))
  },
  /**
   * Rows of revisions.csv (/agri/revisions/:borsa)
   */
  fetchRevisions(_context, borsa: string) {
    return fromDataset(dataset => dataset.revisions(borsa))
  },
  /**
   * Raw series [[date, low, high], ...] of a market (null = not published)
   */
  fetchSeries(_context, market: string): Promise<AgriSeries> {
    return fromDataset(dataset => dataset.series(market))
  },
  /** Read the given borse (default: all the wanted ones), keep the others */
  async load({ commit, dispatch, rootState }, borse?: string[]) {
    borse = borse || wantedBorse(rootState)
    commit('SET_STATUS', 'loading')

    try {
      const dataset = await loadAgriDataset(
        fetchText,
        borse,
        hasAgriDataset() ? getAgriDataset() : undefined
      )

      setAgriDataset(dataset)
      // markets with history
      commit('app/SET_HISTORICAL_MARKETS', dataset.markets(), { root: true })
      commit('SET_DATA', {
        catalog: dataset.catalog(),
        meta: dataset.meta(),
        borse: borse.filter(borsa => !dataset.errors[borsa])
      })
      commit('SET_STATUS', 'ready')

      const failed = Object.keys(dataset.errors)

      if (failed.length) {
        console.error('[agri] some borse failed to load', dataset.errors)
        dispatch(
          'app/showNotice',
          {
            id: 'agri-load-error',
            type: 'error',
            title: `Dati non aggiornati per: ${failed.map(borsaFolder).join(', ')}. Nuovo tentativo entro 30 minuti.`
          },
          { root: true }
        )
      }
    } catch (error) {
      console.error('[agri] failed to load catalog', error)
      commit('SET_ERROR', error.message)
    }
  }
} as ActionTree<AgriState, ModulesState>

const mutations = {
  SET_STATUS(state, status) {
    state.status = status
  },
  SET_ERROR(state, error) {
    state.status = 'error'
    state.error = error
  },
  SET_DATA(state, { catalog, meta }) {
    state.products = (catalog as AgriProduct[]).reduce((acc, product) => {
      acc[product.market] = Object.freeze(product)
      return acc
    }, {})
    state.meta = meta
    state.error = null
  }
} as MutationTree<AgriState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<AgriState, ModulesState>
