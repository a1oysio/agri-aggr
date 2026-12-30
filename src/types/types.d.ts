import 'vite/client'

export interface Market {
  id: string
  exchange: string
  pair: string
}

export interface Volumes {
  timestamp: number
  vbuy: number
  vsell: number
  cbuy: number
  csell: number
  lbuy: number
  lsell: number
}

export interface ProductsStorage {
  exchange: string
  timestamp?: number
  data: ProductsData
}

export interface GifsStorage {
  slug: string
  keyword: string
  timestamp?: number
  data: string[]
}
export interface Workspace {
  version?: number
  createdAt: number
  updatedAt: number
  id: string
  name: string
  states: { [id: string]: any }
}

export interface Preset {
  name: string
  type?: 'preset'
  data: any
  createdAt: number
  updatedAt: number
  markets?: string[]
  version?: string
}

export interface ImportedSound {
  name: string
  data: any
}
export type ProductsData = string[] | { [prop: string]: any }

export interface PreviousSearchSelection {
  label: string
  count: number
  markets: string[]
}

export interface Ticker {
  updated?: boolean
  initialPrice?: number
  price: number
  volume?: number
  volumeDelta?: number
}
