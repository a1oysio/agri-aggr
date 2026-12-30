import type { Workspace } from '@/types/types'

/**
 * Browser storage is shared by every app of the same origin: this fork uses its
 * own names so it never collides with aggr or other forks of it.
 */
export const DB_NAME = 'agri-aggr'
const LEGACY_DB_NAME = 'aggr'

export const STORAGE_KEYS = {
  version: 'agri-aggr:version',
  workspace: 'agri-aggr:workspace',
  dismissedContext: 'agri-aggr:dismissedContext',
  author: 'agri-aggr:author'
}

const KEYS_MARKER = 'agri-aggr:migrated-keys'
const DB_MARKER = 'agri-aggr:migrated-db'

/** One time copy of the legacy (unprefixed) keys, which are left untouched */
export function copyLegacyKeys(storage: Storage) {
  if (storage.getItem(KEYS_MARKER)) {
    return
  }

  for (const [legacyKey, key] of Object.entries(STORAGE_KEYS)) {
    const value = storage.getItem(legacyKey)

    if (value !== null && storage.getItem(key) === null) {
      storage.setItem(key, value)
    }
  }

  storage.setItem(KEYS_MARKER, '1')
}

/** importDB() creates the database named in the file: point it to another one */
export async function renameDbExport(file: Blob, name: string) {
  const json = JSON.parse(await file.text())

  if (!json.data?.databaseName) {
    throw new Error('not a database export')
  }

  json.data.databaseName = name

  return new Blob([JSON.stringify(json)], { type: 'text/json' })
}

/** Workspace to open after restoring a backup: the last one used */
export function latestWorkspaceId(
  workspaces: Pick<Workspace, 'id' | 'createdAt' | 'updatedAt'>[]
): string | null {
  const [latest] = workspaces
    .slice()
    .sort(
      (a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)
    )

  return latest ? latest.id : null
}

/** Address of a workspace: only the hash (GitHub Pages) or the path changes */
export function workspaceUrl(href: string, id: string, strategy: string) {
  const url = new URL(href)

  if (strategy === 'hash') {
    url.hash = id
  } else {
    url.pathname = '/' + id
  }

  return url.href
}

/** One time copy of the legacy database, which is only read */
export function copyLegacyDatabase() {
  // two tabs copying at once would make one delete the other's copy
  return navigator.locks
    ? navigator.locks.request('agri-aggr:migrate-db', copyOnce)
    : copyOnce()
}

async function copyOnce() {
  if (localStorage.getItem(DB_MARKER)) {
    return
  }

  try {
    const { Dexie } = (await import('dexie')) as any

    if (
      (await Dexie.exists(LEGACY_DB_NAME)) &&
      !(await Dexie.exists(DB_NAME))
    ) {
      const { exportDB, importDB } = await import('dexie-export-import')
      const legacy = await new Dexie(LEGACY_DB_NAME).open()

      try {
        const copy = await renameDbExport(await exportDB(legacy), DB_NAME)

        try {
          const imported = await importDB(copy)
          imported.close()
        } catch (error) {
          await Dexie.delete(DB_NAME)
          throw error
        }
      } finally {
        legacy.close()
      }
    }
  } catch (error) {
    console.error('[storage] cannot copy the legacy database', error)
    alert(
      'Non è stato possibile recuperare i workspace salvati in precedenza. I vecchi dati non sono stati modificati.'
    )
  }

  // also after a failure or a reset: never overwrite newer work with old data
  localStorage.setItem(DB_MARKER, '1')
}

if (typeof localStorage !== 'undefined') {
  copyLegacyKeys(localStorage)
}
