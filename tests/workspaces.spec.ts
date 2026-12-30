import { beforeEach, describe, expect, test, vi } from 'vitest'
import { workspaceUrl } from '@/services/storage'

const mocks = vi.hoisted(() => ({
  dismissed: false,
  confirm: vi.fn(),
  saved: vi.fn(),
  dispatch: vi.fn()
}))

vi.mock('@/store', () => ({ default: { dispatch: mocks.dispatch } }))
vi.mock('@/store/panes', () => ({ PaneType: { website: 'website' } }))
vi.mock('@/components/settings/ImportConfirmation.vue', () => ({ default: {} }))
vi.mock('@/services/notificationService', () => ({
  default: {
    hasDismissed: () => mocks.dismissed,
    dismiss: () => (mocks.dismissed = true)
  }
}))
vi.mock('@/services/dialogService', () => ({
  default: { confirm: mocks.confirm, openAsPromise: async () => true }
}))
vi.mock('@/services/workspacesService', () => ({
  default: {
    getWorkspace: async () => null,
    addAndSetWorkspace: mocks.saved,
    savePreset: mocks.saved
  }
}))

const { default: importService } = await import('@/services/importService')

const workspace = () => ({
  id: 'w',
  name: 'w',
  states: {
    panes: { panes: { web: { type: 'website' }, c: { type: 'chart' } } },
    web: { url: 'https://example.com' },
    c: {}
  }
})

describe('import', () => {
  beforeEach(() => {
    mocks.dismissed = false
    mocks.confirm.mockReset()
    mocks.saved.mockReset()
  })

  test('website panes are locked, other panes are not', async () => {
    mocks.confirm.mockResolvedValue(true)
    vi.spyOn(importService, 'getJSON').mockResolvedValue(workspace())

    await importService.importWorkspace(null)

    const { states } = mocks.saved.mock.calls[0][0]
    expect(states.web.locked).toBe(true)
    expect(states.c.locked).toBeUndefined()
  })

  test('a website preset is locked', async () => {
    mocks.dismissed = true
    vi.spyOn(importService, 'getJSON').mockResolvedValue({
      name: 'website:x',
      type: 'website',
      data: { url: 'https://example.com' }
    })

    await importService.importPreset(null)

    expect(mocks.saved.mock.calls[0][0].data.locked).toBe(true)
  })

  test('nothing is imported when the security warning is refused', async () => {
    mocks.confirm.mockResolvedValue(false)
    vi.spyOn(importService, 'getJSON').mockResolvedValue(workspace())

    await expect(importService.importWorkspace(null)).rejects.toThrow()
    expect(mocks.saved).not.toHaveBeenCalled()
  })
})

test('workspaceUrl changes only the hash or the path', () => {
  expect(
    workspaceUrl('https://a.github.io/agri-aggr/#agri', 'mais', 'hash')
  ).toBe('https://a.github.io/agri-aggr/#mais')
  expect(workspaceUrl('http://localhost:8080/local', 'mais', 'history')).toBe(
    'http://localhost:8080/mais'
  )
})
