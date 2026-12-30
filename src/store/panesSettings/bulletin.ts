import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { PriceField } from '@/utils/agriAnalysis'

export interface BulletinPaneState {
  _id?: string
  borsa: string // verona | bologna
  priceField: PriceField
  // rows per list (rises, falls): 0 = all
  limit: number
  // 1st level of category_path ('' = all)
  group: string
  // rises and falls smaller than this |%| are hidden (0 = none)
  minPct: number
}

const getters = {} as GetterTree<BulletinPaneState, ModulesState>

const state = {
  borsa: 'verona',
  priceField: 'mid',
  limit: 10,
  group: '',
  minPct: 0
} as BulletinPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<BulletinPaneState, ModulesState>

const mutations = {
  SET_BORSA(state, value: string) {
    state.borsa = value
    state.group = ''
  },
  SET_GROUP(state, value: string) {
    state.group = value
  },
  SET_MIN_PCT(state, value: string) {
    if (+value >= 0 && isFinite(+value)) {
      state.minPct = +value
    }
  },
  SET_PRICE_FIELD(state, value: PriceField) {
    state.priceField = value
  },
  SET_LIMIT(state, value: number) {
    state.limit = Math.max(0, Math.round(value) || 0)
  }
} as MutationTree<BulletinPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<BulletinPaneState, ModulesState>
