import { describe, expect, it } from 'vitest'
import {
  copyLegacyKeys,
  latestWorkspaceId,
  renameDbExport,
  STORAGE_KEYS
} from '../src/services/storage'

function fakeStorage(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial))

  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value)
  } as unknown as Storage
}

describe('storage', () => {
  it('copies the legacy keys only once and keeps them', () => {
    const storage = fakeStorage({ workspace: 'abcd' })

    copyLegacyKeys(storage)
    expect(storage.getItem(STORAGE_KEYS.workspace)).toBe('abcd')
    expect(storage.getItem(STORAGE_KEYS.version)).toBeNull()

    storage.setItem('version', '9')
    copyLegacyKeys(storage)
    expect(storage.getItem(STORAGE_KEYS.version)).toBeNull()
    expect(storage.getItem('workspace')).toBe('abcd')
  })

  it('renames a database export without touching its data', async () => {
    const file = new Blob([
      JSON.stringify({ data: { databaseName: 'aggr', data: [1] } })
    ])
    const renamed = await renameDbExport(file, 'agri-aggr')

    expect(JSON.parse(await renamed.text())).toEqual({
      data: { databaseName: 'agri-aggr', data: [1] }
    })
    await expect(renameDbExport(new Blob(['{}']), 'x')).rejects.toThrow()
  })

  it('opens the most recently used workspace of a backup', () => {
    expect(
      latestWorkspaceId([
        { id: 'grano-duro', createdAt: 1, updatedAt: 5 },
        { id: 'soia', createdAt: 9, updatedAt: null },
        { id: 'mais', createdAt: 2, updatedAt: 3 }
      ])
    ).toBe('soia')
    expect(latestWorkspaceId([])).toBeNull()
  })
})
