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
  // past seasons turned off in the legend, by starting year (display only:
  // they stay in the statistics)
  hiddenSeasons: { [year: number]: boolean }
  // colors chosen by the user, by starting year
  seasonColors: { [year: number]: string }
}

const getters = {} as GetterTree<SeasonalityPaneState, ModulesState>

const state = {
  priceField: 'mid',
  startMonth: 0,
  indexed: false,
  historySeasons: 0,
  band: 'minmax',
  showPastSeasons: true,
  hiddenSeasons: {},
  seasonColors: {}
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
  },
  TOGGLE_SEASON(state, year: number) {
    state.hiddenSeasons = {
      ...state.hiddenSeasons,
      [year]: !state.hiddenSeasons[year]
    }
  },
  SET_HIDDEN_SEASONS(state, years: number[]) {
    state.hiddenSeasons = years.reduce(
      (hidden, year) => ({ ...hidden, [year]: true }),
      {}
    )
  },
  SET_SEASON_COLOR(state, { year, color }: { year: number; color: string }) {
    state.seasonColors = { ...state.seasonColors, [year]: color }
  },
  RESET_SEASON_COLORS(state) {
    state.seasonColors = {}
  }
} as MutationTree<SeasonalityPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<SeasonalityPaneState, ModulesState>
