import { MutationTree, ActionTree, GetterTree, Module } from 'vuex'
import { ModulesState } from '..'
import { PriceField, ThresholdUnit } from '@/utils/agriAnalysis'

/**
 * Sell rule of the pane. The storage contract of the product (delivery,
 * payment start, sell-by date, fee) is shared with the storage pane and lives
 * in settings.storageTerms[market]; the rule below is per pane.
 */
export interface StrategyPaneState {
  _id?: string
  priceField: PriceField
  productionCost: number | null // EUR per unit of the product
  takeProfit: number | null
  takeProfitUnit: ThresholdUnit
  stopLoss: number | null
  stopLossUnit: ThresholdUnit
}

const getters = {} as GetterTree<StrategyPaneState, ModulesState>

const state = {
  priceField: 'mid',
  productionCost: null,
  takeProfit: null,
  takeProfitUnit: 'eur',
  stopLoss: null,
  stopLossUnit: 'eur'
} as StrategyPaneState

const actions = {
  async boot() {
    //
  }
} as ActionTree<StrategyPaneState, ModulesState>

const mutations = {
  SET_PRICE_FIELD(state, value: PriceField) {
    state.priceField = value
  },
  SET_PARAM(
    state,
    { key, value }: { key: keyof StrategyPaneState; value: any }
  ) {
    state[key as string] = value
  }
} as MutationTree<StrategyPaneState>

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations
} as Module<StrategyPaneState, ModulesState>
