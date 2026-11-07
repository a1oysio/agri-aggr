import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { PriceField } from '@/utils/agriAnalysis'

export type WatchlistSortBy = 'order' | 'name' | 'price' | 'abs' | 'pct'

export interface WatchlistPaneState {
  _id?: string
  // price shown and used for the changes
  priceField: PriceField
  sortBy: WatchlistSortBy
  sortDesc: boolean
  // show the category under the product name
  showCategory: boolean
  // show the borsa (VR / BO) before the product name
  showBorsa: boolean
}

const getters = {} as GetterTree<WatchlistPaneState, ModulesState>

const state = {
  priceField: 'mid',
  sortBy: 'order',
  sortDesc: false,
  showCategory: true,
  showBorsa: true
} as WatchlistPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<WatchlistPaneState, ModulesState>

const mutations = {
  SET_PRICE_FIELD(state, value: PriceField) {
    state.priceField = value
  },
  SET_SORT(state, sortBy: WatchlistSortBy) {
    if (state.sortBy === sortBy) {
      if (state.sortDesc) {
        // third click: back to the order of insertion
        state.sortBy = 'order'
        state.sortDesc = false
      } else {
        state.sortDesc = true
      }
    } else {
      state.sortBy = sortBy
      state.sortDesc = false
    }
  },
  TOGGLE_SHOW_CATEGORY(state) {
    state.showCategory = !state.showCategory
  },
  TOGGLE_SHOW_BORSA(state) {
    state.showBorsa = !state.showBorsa
  }
} as MutationTree<WatchlistPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<WatchlistPaneState, ModulesState>
