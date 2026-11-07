import { describe, expect, test, vi } from 'vitest'

vi.mock('@/store', () => ({
  default: { state: { app: { historicalMarkets: [] } } }
}))
vi.mock('@/utils/constants', () => ({ PRODUCTS_EXPIRES_AFTER: 0 }))
vi.mock('@/services/aggregatorService', () => ({ default: {} }))
vi.mock('@/services/workspacesService', () => ({ default: {} }))

import {
  getMarketProduct,
  isAgriMarket,
  parseMarket
} from '@/services/productsService'

describe('agri markets', () => {
  test('parseMarket accepts BORSA:code', () => {
    expect(parseMarket('VERONA:4')).toEqual(['VERONA', '4'])
    expect(parseMarket('BOLOGNA:649')).toEqual(['BOLOGNA', '649'])
  })

  test('getMarketProduct returns one distinct product per market', () => {
    expect(getMarketProduct('VERONA', '4')).toEqual({
      id: 'VERONA:4',
      base: '4',
      quote: '',
      pair: '4',
      local: 'VERONA:4',
      exchange: 'VERONA',
      type: 'spot'
    })
    expect(getMarketProduct('VERONA', '2').local).not.toBe(
      getMarketProduct('BOLOGNA', '2').local
    )
  })

  test('isAgriMarket', () => {
    expect(isAgriMarket('VERONA:4')).toBe(true)
    expect(isAgriMarket('BINANCE:btcusdt')).toBe(false)
  })
})
