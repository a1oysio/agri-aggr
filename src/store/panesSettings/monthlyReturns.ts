import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { PriceField } from '@/utils/agriAnalysis'

export interface MonthlyReturnsPaneState {
  _id?: string
  // price used for the first/last observation of the month
  priceField: PriceField
  // print the % inside the cells
  showValues: boolean
  // color intensity proportional to |%| (otherwise sign only)
  scaleColors: boolean
}

const getters = {} as GetterTree<MonthlyReturnsPaneState, ModulesState>

const state = {
  priceField: 'mid',
  showValues: true,
  scaleColors: true
} as MonthlyReturnsPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<MonthlyReturnsPaneState, ModulesState>

const mutations = {
  SET_PRICE_FIELD(state, value: PriceField) {
    state.priceField = value
  },
  TOGGLE_SHOW_VALUES(state) {
    state.showValues = !state.showValues
  },
  TOGGLE_SCALE_COLORS(state) {
    state.scaleColors = !state.scaleColors
  }
} as MutationTree<MonthlyReturnsPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<MonthlyReturnsPaneState, ModulesState>
