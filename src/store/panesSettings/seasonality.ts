import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { PriceField } from '@/utils/agriAnalysis'

export type SeasonalBand = 'minmax' | 'p10p90'

export interface SeasonalityPaneState {
  _id?: string
  // price used for each observation
  priceField: PriceField
  // month in which the seasonal year starts (0 = january)
  startMonth: number
  // plot price / first quoted price of the season * 100
  indexed: boolean
  // past seasons used for the statistics (0 = all)
  historySeasons: number
  // band drawn around the median of past seasons
  band: SeasonalBand
  // one thin line per past season
  showPastSeasons: boolean
}

const getters = {} as GetterTree<SeasonalityPaneState, ModulesState>

const state = {
  priceField: 'mid',
  startMonth: 0,
  indexed: false,
  historySeasons: 0,
  band: 'minmax',
  showPastSeasons: true
} as SeasonalityPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<SeasonalityPaneState, ModulesState>

const mutations = {
  SET_PRICE_FIELD(state, value: PriceField) {
    state.priceField = value
  },
  SET_START_MONTH(state, value: number) {
    state.startMonth = Math.max(0, Math.min(11, Math.round(value)))
  },
  TOGGLE_INDEXED(state) {
    state.indexed = !state.indexed
  },
  SET_HISTORY_SEASONS(state, value: number) {
    state.historySeasons = Math.max(0, Math.round(value) || 0)
  },
  SET_BAND(state, value: SeasonalBand) {
    state.band = value
  },
  TOGGLE_PAST_SEASONS(state) {
    state.showPastSeasons = !state.showPastSeasons
  }
} as MutationTree<SeasonalityPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<SeasonalityPaneState, ModulesState>
