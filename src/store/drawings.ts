import Vue from 'vue'
import { ActionTree, Module, MutationTree } from 'vuex'
import { Drawing, DrawingType } from '@/utils/drawings'
import { ModulesState } from '.'

/**
 * User drawings, by product (BORSA:code): price levels only make sense on the
 * product (and unit) they were drawn on. Shared by every chart of every
 * workspace: saved in localStorage, not in the workspace state.
 */
export interface DrawingsState {
  byMarket: { [market: string]: Drawing[] }
  styles: {
    [type in DrawingType]: Pick<Drawing, 'color' | 'width' | 'dash'>
  }
}

const state: DrawingsState = {
  byMarket: {},
  styles: {
    hline: { color: 'rgb(255,193,7)', width: 1, dash: 'solid' },
    rect: { color: 'rgb(33,150,243)', width: 1, dash: 'solid' }
  }
}

export const DRAWINGS_STORAGE_KEY = 'agri-aggr:drawings'

const mutations = {
  LOAD(state, saved: Partial<DrawingsState>) {
    Object.assign(state, saved)
  },
  ADD_DRAWING(state, { market, drawing }) {
    if (!state.byMarket[market]) {
      Vue.set(state.byMarket, market, [])
    }

    state.byMarket[market].push(drawing)
  },
  UPDATE_DRAWING(state, { market, id, changes }) {
    const drawing = (state.byMarket[market] || []).find(d => d.id === id)

    if (!drawing) {
      return
    }

    Object.assign(drawing, changes)

    // the last style used becomes the default of that tool
    const { color, width, dash } = drawing
    state.styles[drawing.type] = { color, width, dash }
  },
  REMOVE_DRAWING(state, { market, id }) {
    const drawings: Drawing[] = state.byMarket[market] || []
    const index = drawings.findIndex(d => d.id === id)

    if (index !== -1) {
      drawings.splice(index, 1)
    }
  }
} as MutationTree<DrawingsState>

const actions = {
  boot({ commit }) {
    try {
      commit('LOAD', JSON.parse(localStorage.getItem(DRAWINGS_STORAGE_KEY)))
    } catch (error) {
      console.error('[drawings] cannot read saved drawings', error)
    }

    // drawings are shared: another tab saving must not be overwritten here
    window.addEventListener('storage', event => {
      if (event.key === DRAWINGS_STORAGE_KEY && event.newValue) {
        commit('LOAD', JSON.parse(event.newValue))
      }
    })
  }
} as ActionTree<DrawingsState, ModulesState>

export default {
  namespaced: true,
  state,
  actions,
  mutations
} as Module<DrawingsState, ModulesState>
