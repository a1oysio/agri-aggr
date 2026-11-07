import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { PriceField } from '@/utils/agriAnalysis'

export interface BulletinPaneState {
  _id?: string
  borsa: string // verona | bologna
  priceField: PriceField
  // rows per list (rises, falls): 0 = all
  limit: number
}

const getters = {} as GetterTree<BulletinPaneState, ModulesState>

const state = {
  borsa: 'verona',
  priceField: 'mid',
  limit: 10
} as BulletinPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<BulletinPaneState, ModulesState>

const mutations = {
  SET_BORSA(state, value: string) {
    state.borsa = value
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
