import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { PriceField } from '@/utils/agriAnalysis'

/**
 * Pane options only: the storage contract of each product is shared by every
 * pane and stored in settings.storageTerms[market].
 */
export interface StorageAnalysisPaneState {
  _id?: string
  // price used for each observation
  priceField: PriceField
  // one thin line per past campaign
  showCampaigns: boolean
}

const getters = {} as GetterTree<StorageAnalysisPaneState, ModulesState>

const state = {
  priceField: 'mid',
  showCampaigns: true
} as StorageAnalysisPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<StorageAnalysisPaneState, ModulesState>

const mutations = {
  SET_PRICE_FIELD(state, value: PriceField) {
    state.priceField = value
  },
  TOGGLE_CAMPAIGNS(state) {
    state.showCampaigns = !state.showCampaigns
  }
} as MutationTree<StorageAnalysisPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<StorageAnalysisPaneState, ModulesState>
