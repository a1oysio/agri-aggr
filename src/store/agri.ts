import { ActionTree, GetterTree, Module, MutationTree } from 'vuex'
import { getApiUrl } from '@/utils/helpers'
import { isAgriExchange } from '@/services/productsService'
import { ModulesState } from '.'

/**
 * Shared agricultural data loaded from aggr-server /agri/* endpoints
 * (contract: aggr-server/docs/agri-api.md). Not persisted in the workspace.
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

// raw series cache (not reactive, not persisted); cleared on catalog reload
const seriesCache: { [key: string]: Promise<AgriSeries> } = {}

async function getJson(path: string) {
  const response = await fetch(getApiUrl(path))

  if (!response.ok) {
    throw new Error(`${path}: HTTP ${response.status}`)
  }

  return response.json()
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

const actions = {
  async boot({ dispatch }) {
    await dispatch('load')
  },
  /**
   * Raw series [[date, low, high], ...] of a market (null = not published)
   */
  fetchSeries(_context, market: string): Promise<AgriSeries> {
    if (!seriesCache[market]) {
      seriesCache[market] = getJson(
        'agri/series/' + encodeURIComponent(market)
      ).catch(error => {
        delete seriesCache[market]
        throw error
      })
    }

    return seriesCache[market]
  },
  async load({ commit }) {
    commit('SET_STATUS', 'loading')

    for (const key in seriesCache) {
      delete seriesCache[key]
    }

    try {
      const [catalog, meta] = await Promise.all([
        getJson('agri/catalog'),
        getJson('agri/meta')
      ])

      commit('SET_DATA', { catalog, meta })
      commit('SET_STATUS', 'ready')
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
