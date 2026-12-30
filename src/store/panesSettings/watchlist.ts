import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { ChangeBand, PriceField } from '@/utils/agriAnalysis'
import { randomString } from '@/utils/helpers'

export type WatchlistSortBy =
  | 'order'
  | 'name'
  | 'price'
  | 'abs'
  | 'pct'
  | 'w4'
  | 'w52'
  | 'date'

export type WatchlistColumn = 'unit' | 'w4' | 'w52' | 'date'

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
  // optional columns
  columns: { [column in WatchlistColumn]: boolean }
  // row background by band of |change %| (like aggr liquidation thresholds)
  animateRows: boolean
  bands: ChangeBand[]
}

const getters = {} as GetterTree<WatchlistPaneState, ModulesState>

const state = {
  priceField: 'mid',
  sortBy: 'order',
  sortDesc: false,
  showCategory: true,
  showBorsa: true,
  columns: { unit: false, w4: false, w52: false, date: false },
  animateRows: true,
  bands: [
    {
      id: 'move',
      minPct: 1,
      upColor: 'rgba(100, 157, 102, 0.15)',
      downColor: 'rgba(239, 67, 82, 0.15)',
      effect: 'none'
    },
    {
      id: 'significant',
      minPct: 3,
      upColor: 'rgba(100, 157, 102, 0.3)',
      downColor: 'rgba(239, 67, 82, 0.3)',
      effect: 'pulse'
    },
    {
      id: 'strong',
      minPct: 5,
      upColor: 'rgba(100, 157, 102, 0.45)',
      downColor: 'rgba(239, 67, 82, 0.45)',
      effect: 'wave'
    },
    {
      id: 'huge',
      minPct: 10,
      upColor: 'rgba(76, 175, 80, 0.55)',
      downColor: 'rgba(244, 67, 54, 0.55)',
      effect: 'flash'
    }
  ]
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
  },
  TOGGLE_COLUMN(state, column: WatchlistColumn) {
    state.columns = { ...state.columns, [column]: !state.columns[column] }

    if (!state.columns[column] && state.sortBy === column) {
      state.sortBy = 'order'
      state.sortDesc = false
    }
  },
  TOGGLE_ANIMATE_ROWS(state) {
    state.animateRows = !state.animateRows
  },
  ADD_BAND(state) {
    const last = state.bands[state.bands.length - 1]

    state.bands.push({
      ...(last || {
        upColor: 'rgba(100, 157, 102, 0.3)',
        downColor: 'rgba(239, 67, 82, 0.3)',
        effect: 'none'
      }),
      id: randomString(8),
      minPct: last ? last.minPct * 2 : 1
    })
  },
  UPDATE_BAND(state, { id, prop, value }) {
    const band = state.bands.find(b => b.id === id)

    if (!band) {
      return
    }

    if (prop === 'minPct') {
      value = Number(value)

      if (!isFinite(value) || value < 0) {
        return
      }
    }

    band[prop] = value
  },
  REMOVE_BAND(state, id: string) {
    state.bands = state.bands.filter(b => b.id !== id)
  }
} as MutationTree<WatchlistPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<WatchlistPaneState, ModulesState>
