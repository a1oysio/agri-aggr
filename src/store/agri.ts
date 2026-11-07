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
   * Reload catalog (and clear series cache) when the server dataset changed
   */
  async checkForUpdates({ state, dispatch }) {
    try {
      const meta = await getJson('agri/meta')
      const changed = Object.keys(meta).some(
        borsa =>
          !state.meta[borsa] ||
          state.meta[borsa].meta.generated_at !== meta[borsa].meta.generated_at
      )

      if (changed) {
        await dispatch('load')
      }
    } catch (error) {
      console.warn('[agri] meta check failed', error.message)
    }
  },
  /**
   * Last two quoted observations of each market (/agri/latest)
   */
  fetchLatest(_context, markets: string[]): Promise<AgriLatest> {
    if (!markets.length) {
      return Promise.resolve({})
    }

    return getJson(
      'agri/latest?markets=' + markets.map(encodeURIComponent).join(',')
    )
  },
  /**
   * Rows of the last `weeks` weeks before the last quotation of each market
   * (/agri/recent), requested in chunks of 400 markets
   */
  async fetchRecent(
    _context,
    { markets, weeks = 53 }: { markets: string[]; weeks?: number }
  ): Promise<{ [market: string]: [string, number | null, number | null][] }> {
    const output = {}

    for (let i = 0; i < markets.length; i += 400) {
      const chunk = markets.slice(i, i + 400)

      Object.assign(
        output,
        await getJson(
          `agri/recent?weeks=${weeks}&markets=` +
            chunk.map(encodeURIComponent).join(',')
        )
      )
    }

    return output
  },
  /**
   * One bulletin (ISO week) vs the previous one (/agri/bulletin/:borsa)
   */
  fetchBulletin(_context, { borsa, date }: { borsa: string; date?: string }) {
    return getJson(
      `agri/bulletin/${encodeURIComponent(borsa)}` +
        (date ? `?date=${encodeURIComponent(date)}` : '')
    )
  },
  /**
   * Rows of revisions.csv (/agri/revisions/:borsa)
   */
  fetchRevisions(_context, borsa: string) {
    return getJson(`agri/revisions/${encodeURIComponent(borsa)}`)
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
