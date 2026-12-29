import { afterEach, expect, test, vi } from 'vitest'
import Vue from 'vue'
import Vuex from 'vuex'
import drawings, { DRAWINGS_STORAGE_KEY } from '@/store/drawings'

afterEach(() => vi.unstubAllGlobals())

test('drawings saved by another tab are loaded, not overwritten', async () => {
  const listeners = []
  vi.stubGlobal('localStorage', { getItem: () => null })
  vi.stubGlobal('window', {
    addEventListener: (type, fn) => type === 'storage' && listeners.push(fn)
  })
  Vue.use(Vuex)
  const store = new Vuex.Store<any>({ modules: { drawings } } as any)
  await store.dispatch('drawings/boot')

  const saved = { byMarket: { 'VERONA:4': [{ id: 'a' }] } }
  listeners.forEach(fn =>
    fn({ key: DRAWINGS_STORAGE_KEY, newValue: JSON.stringify(saved) })
  )
  listeners.forEach(fn => fn({ key: 'other', newValue: '{"byMarket":{}}' }))

  expect(store.state.drawings.byMarket).toEqual(saved.byMarket)
})
