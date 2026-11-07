import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { PriceField } from '@/utils/agriAnalysis'

export type MarketMapSort = 'order' | 'name' | 'w1' | 'w4' | 'w13' | 'w52'

export interface MarketMapPaneState {
  _id?: string
  borsa: string // verona | bologna
  group: string // 1st level of category_path ('' = first available)
  priceField: PriceField
  // hide products not quoted in the latest bulletin of the exchange
  onlyLatest: boolean
  // color intensity proportional to |%| within each column
  scaleColors: boolean
  sortBy: MarketMapSort
  sortDesc: boolean
}

const getters = {} as GetterTree<MarketMapPaneState, ModulesState>

const state = {
  borsa: 'verona',
  group: '',
  priceField: 'mid',
  onlyLatest: true,
  scaleColors: true,
  sortBy: 'order',
  sortDesc: false
} as MarketMapPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<MarketMapPaneState, ModulesState>

const mutations = {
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
  TOGGLE_SCALE_COLORS(state) {
    state.scaleColors = !state.scaleColors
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
