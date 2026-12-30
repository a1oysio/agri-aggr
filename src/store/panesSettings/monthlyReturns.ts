import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { MonthlyMethod, PriceField } from '@/utils/agriAnalysis'
import {
  HeatColorState,
  heatColorMutations,
  heatColorState
} from '@/utils/heatColors'

export interface MonthlyReturnsPaneState extends HeatColorState {
  _id?: string
  // price used for each observation
  priceField: PriceField
  // what each month is compared with
  method: MonthlyMethod
  // month in which a row starts (0 = january)
  startMonth: number
  // print the % inside the cells
  showValues: boolean
  // summary rows (mean, median, share of rises) and total column
  showMean: boolean
  showMedian: boolean
  showUp: boolean
  showTotal: boolean
}

const getters = {} as GetterTree<MonthlyReturnsPaneState, ModulesState>

const state = {
  ...heatColorState,
  priceField: 'mid',
  method: 'monthEnd',
  startMonth: 0,
  showValues: true,
  showMean: true,
  showMedian: true,
  showUp: true,
  showTotal: true
} as MonthlyReturnsPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<MonthlyReturnsPaneState, ModulesState>

const mutations = {
  ...heatColorMutations,
  SET_PRICE_FIELD(state, value: PriceField) {
    state.priceField = value
  },
  SET_METHOD(state, value: MonthlyMethod) {
    state.method = value
  },
  SET_START_MONTH(state, value: number) {
    state.startMonth = Math.max(0, Math.min(11, Math.round(value)))
  },
  TOGGLE_SHOW_VALUES(state) {
    state.showValues = !state.showValues
  },
  TOGGLE_SUMMARY(
    state,
    prop: 'showMean' | 'showMedian' | 'showUp' | 'showTotal'
  ) {
    state[prop] = !state[prop]
  }
} as MutationTree<MonthlyReturnsPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<MonthlyReturnsPaneState, ModulesState>
