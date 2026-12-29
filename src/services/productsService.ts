import store from '@/store'

const PARSE_MARKET_REGEX = /([^:]*):(.*)/

/**
 * Agricultural commodity exchanges read by services/agriData.ts.
 * Their markets (ex: VERONA:4) are historical only: no realtime connection.
 */
export const AGRI_EXCHANGES = [
  'VERONA',
  'BOLOGNA',
  'FOGGIA',
  'FOGGIA_OLIVICOLI',
  'TORINO',
  'VERONA_ENERGIA'
]

export function isAgriExchange(exchangeId: string) {
  return AGRI_EXCHANGES.indexOf(exchangeId) !== -1
}

export function isAgriMarket(market: string) {
  return isAgriExchange(market.split(':')[0])
}

export const indexedProducts = {}

export const marketDecimals = {}

/** Product codes of an exchange, from the agri catalog (historicalMarkets) */
export function getExchangeSymbols(exchangeId: string): string[] {
  const prefix = exchangeId + ':'

  return store.state.app.historicalMarkets
    .filter(market => market.indexOf(prefix) === 0)
    .map(market => market.slice(prefix.length))
}

export function parseMarket(market: string) {
  return market.match(PARSE_MARKET_REGEX).slice(1, 3)
}

export function getMarketProduct(exchangeId: string, symbol: string) {
  const id = exchangeId + ':' + symbol

  // one product per market: local is the market id itself, so that two
  // products are never merged together (different goods / units)
  return {
    id,
    base: symbol,
    quote: '',
    pair: symbol,
    local: id,
    exchange: exchangeId,
    type: 'spot'
  }
}

export async function indexProducts(exchangeId: string, symbols: string[]) {
  console.debug(`[products.${exchangeId}] indexed ${symbols.length} products`)

  indexedProducts[exchangeId] = symbols.map(symbol =>
    getMarketProduct(exchangeId, symbol)
  )

  return indexedProducts[exchangeId]
}

export async function ensureIndexedProducts(filter?: {
  [id: string]: boolean
}) {
  let indexChanged = false

  for (const exchangeId of store.getters['exchanges/getExchanges']) {
    if (
      (filter && !filter[exchangeId]) ||
      store.state.exchanges[exchangeId].disabled === true ||
      indexedProducts[exchangeId]
    ) {
      continue
    }

    await indexProducts(exchangeId, getExchangeSymbols(exchangeId))

    indexChanged = true
  }

  return indexChanged
}

export async function resolvePairs(pairs: string[]) {
  const markets = []

  const historicalMarkets = store.state.app.historicalMarkets
  const searchPreference = store.state.settings.searchTypes
  const historicalOnly = searchPreference.historical
  const searchTypes = {
    spot: searchPreference.spots,
    perp: searchPreference.perpetuals,
    future: searchPreference.futures
  }
  const allTypes = !(searchTypes.spot || searchTypes.perp || searchTypes.future)
  const searchQuotes = store.state.settings.searchQuotes
  const allQuotes = !Object.values(searchQuotes).find(filtered => !!filtered)

  for (const exchangeId of store.getters['exchanges/getExchanges']) {
    if (store.state.exchanges[exchangeId].disabled === true) {
      continue
    }

    for (const symbol of getExchangeSymbols(exchangeId)) {
      const product = getMarketProduct(exchangeId, symbol)

      if (historicalOnly && historicalMarkets.indexOf(product.id) === -1) {
        continue
      }

      if (!allTypes && !searchTypes[product.type]) {
        continue
      }

      if (!allQuotes && !searchQuotes[product.quote]) {
        continue
      }

      if (pairs.indexOf(product.local) !== -1) {
        markets.push(product.id)
      }
    }
  }

  if (!markets.length) {
    return null
  }

  return markets
}

export async function resolvePair(base: string, quote: string) {
  const markets = []

  for (const exchangeId in indexedProducts) {
    if (store.state.exchanges[exchangeId].disabled === true) {
      continue
    }

    for (const product of indexedProducts[exchangeId]) {
      if (product.base === base && product.quote === quote) {
        markets.push(product.id)
      }
    }
  }

  return markets
}

export function formatAmount(amount, decimals?: number) {
  const negative = amount < 0

  amount = Math.abs(amount)

  if (amount >= 1000000000) {
    amount =
      +(amount / 1000000000).toFixed(isNaN(decimals) ? 1 : decimals) + ' B'
  } else if (amount >= 1000000) {
    amount = +(amount / 1000000).toFixed(isNaN(decimals) ? 1 : decimals) + ' M'
  } else if (amount >= 1000) {
    amount = +(amount / 1000).toFixed(isNaN(decimals) ? 1 : decimals) + ' K'
  } else {
    amount = +amount.toFixed(isNaN(decimals) ? 2 : decimals)
  }

  if (negative) {
    return '-' + amount
  } else {
    return amount
  }
}

export function countDecimals(value) {
  const parts = value.toString().split('.')

  if (parts.length === 2) {
    return parts[1].length
  }

  return 0
}

export function formatMarketPrice(price, market): string {
  if (typeof marketDecimals[market] === 'undefined') {
    return price
  }

  if (!price) {
    price = 0
  }

  return price.toFixed(marketDecimals[market])
}

export function formatPrice(price, precision?: number): number {
  if (!precision) {
    return parseInt(price)
  }

  if (!price) {
    price = 0
  }

  return price.toFixed(precision)
}
