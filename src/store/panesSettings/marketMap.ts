import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { MAP_LAGS, MAP_LAG_CHOICES, PriceField } from '@/utils/agriAnalysis'
import {
  HeatColorState,
  heatColorMutations,
  heatColorState
} from '@/utils/heatColors'

// 'order', 'name' or 'w' + weeks (w4)
export type MarketMapSort = string

export interface MarketMapPaneState extends HeatColorState {
  _id?: string
  borsa: string // verona | bologna
  group: string // 1st level of category_path ('' = first available)
  priceField: PriceField
  // hide products not quoted in the latest bulletin of the exchange
  onlyLatest: boolean
  // columns, by weeks (an object: arrays are merged by index on duplicate)
  lags: { [weeks: number]: boolean }
  sortBy: MarketMapSort
  sortDesc: boolean
}

const getters = {} as GetterTree<MarketMapPaneState, ModulesState>

const state = {
  ...heatColorState,
  borsa: 'verona',
  group: '',
  priceField: 'mid',
  onlyLatest: true,
  lags: MAP_LAGS.reduce((lags, weeks) => ({ ...lags, [weeks]: true }), {}),
  sortBy: 'order',
  sortDesc: false
} as MarketMapPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<MarketMapPaneState, ModulesState>

const mutations = {
  ...heatColorMutations,
  SET_BORSA(state, value: string) {
    state.borsa = value
    state.group = ''
  },
  SET_GROUP(state, value: string) {
    state.group = value
  },
  SET_PRICE_FIELD(state, value: PriceField) {
    state.priceField = value
  },
  TOGGLE_ONLY_LATEST(state) {
    state.onlyLatest = !state.onlyLatest
  },
  TOGGLE_LAG(state, weeks: number) {
    const lags = { ...state.lags, [weeks]: !state.lags[weeks] }

    // at least one column
    if (!MAP_LAG_CHOICES.some(choice => lags[choice])) {
      return
    }

    state.lags = lags

    if (!lags[weeks] && state.sortBy === 'w' + weeks) {
      state.sortBy = 'order'
      state.sortDesc = false
    }
  },
  SET_SORT(state, value: MarketMapSort) {
    if (state.sortBy === value) {
      state.sortDesc = !state.sortDesc
    } else {
      state.sortBy = value
      state.sortDesc = value !== 'order' && value !== 'name'
    }
  }
} as MutationTree<MarketMapPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<MarketMapPaneState, ModulesState>
