import Vue from 'vue'
import Vuex, { Module, StoreOptions } from 'vuex'
import { bootPane, registerModule, scheduleSync } from '@/utils/store'

import app, { AppState } from './app'
import settings, { SettingsState } from './settings'
import exchanges, { ExchangesState } from './exchanges'
import panes, { PanesState } from './panes'
import agri, { AgriState } from './agri'
import drawings, { DrawingsState, DRAWINGS_STORAGE_KEY } from './drawings'
import { Workspace } from '@/types/types'
import { resolvePairs } from '../services/productsService'
import panesSettings from './panesSettings'

Vue.use(Vuex)

export interface AppModuleTree<R> {
  [key: string]: Module<any, R>
}

export interface ModulesState {
  app: AppState
  settings: SettingsState
  panes: PanesState
  exchanges: ExchangesState
  agri: AgriState
  drawings: DrawingsState
}

const store = new Vuex.Store({} as StoreOptions<ModulesState>)
const modules = {
  app,
  settings,
  exchanges,
  panes,
  agri,
  drawings
} as AppModuleTree<ModulesState>

store.subscribe((mutation, state: any) => {
  const moduleId = mutation.type.split('/')[0]

  if (moduleId === 'drawings' && mutation.type !== 'drawings/LOAD') {
    localStorage.setItem(DRAWINGS_STORAGE_KEY, JSON.stringify(state.drawings))
  }

  if (state[moduleId] && typeof state[moduleId]._id !== 'undefined') {
    scheduleSync(state[moduleId])
  }
})

export async function boot(workspace?: Workspace, pairsFromURL?: string[]) {
  console.log(
    `[store] booting on workspace "${workspace.name}" (${workspace.id})`
  )

  console.info(`loading core module`)
  await registerModule('app', modules['app'])
  await store.dispatch('app/boot')

  console.info(`setting up workspace`)
  await registerModule('settings', modules['settings'])
  await store.dispatch('settings/boot')

  console.info(`loading drawings`)
  await registerModule('drawings', modules['drawings'])
  await store.dispatch('drawings/boot')

  console.info(`loading panes`)
  await registerModule('panes', modules['panes'])
  await store.dispatch('panes/boot')

  console.info(`registering exchanges`)
  await registerModule('exchanges', modules['exchanges'])

  console.info(`preparing active exchanges`)
  await store.dispatch('exchanges/boot')

  // after panes and exchanges: only the borse in use are downloaded
  console.info(`loading agri catalog`)
  await registerModule('agri', modules['agri'])
  await store.dispatch('agri/boot')

  for (const paneId in store.state.panes.panes) {
    if (!panesSettings[store.state.panes.panes[paneId].type]) {
      await store.dispatch('panes/removePane', paneId)
      continue
    }

    console.info(`registering pane module ${paneId}`)

    await registerModule(paneId, {}, false, store.state.panes.panes[paneId])

    await bootPane(paneId)
  }

  store.dispatch('app/setBooted')

  let marketsOverride

  if (pairsFromURL) {
    marketsOverride = await resolvePairs(pairsFromURL)
  }

  await store.dispatch('panes/refreshMarketsListeners', {
    markets: marketsOverride
  })

  store.commit('app/SET_EXCHANGES_READY')
}

export default store
