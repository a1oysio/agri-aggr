import Exchange from '../exchange'

// Crypto exchange connectors were removed (agri fork). Agricultural exchanges
// (VERONA, BOLOGNA) are historical only and never go through the worker.
export const exchanges = [] as Exchange[]

export function getExchangeById(id: string) {
  for (const exchange of exchanges) {
    if (exchange.id.toLowerCase() === id.toLowerCase()) {
      return exchange
    }
  }
}
