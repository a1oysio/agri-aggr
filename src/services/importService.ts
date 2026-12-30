import { Preset } from '@/types/types'
import dialogService from './dialogService'
import workspacesService from './workspacesService'
import SettingsImportConfirmation from '../components/settings/ImportConfirmation.vue'
import store from '@/store'
import notificationService from './notificationService'
import { PaneType } from '../store/panes'
import { IndicatorSettings } from '@/store/panesSettings/chart'
import { SeriesOptions, SeriesOptionsMap } from 'lightweight-charts'
import {
  DB_NAME,
  latestWorkspaceId,
  renameDbExport,
  STORAGE_KEYS
} from './storage'

export interface ExportedIndicator {
  name: string
  data: IndicatorSettings & { presets: Preset[] }
}

class ImportService {
  getJSON(file: File) {
    return new Promise<any>((resolve, reject) => {
      const reader = new FileReader()

      reader.onload = event => {
        try {
          const json = JSON.parse(event.target.result as string)

          resolve(json)
        } catch (error) {
          reject(error)
        }
      }

      reader.readAsText(file)
    }).catch(() => {
      throw new Error('Unable to read file')
    })
  }

  /** Read a file chosen by the user, once they accepted the risk of scripts */
  async readImport(file: File) {
    const json = await this.getJSON(file)

    if (!notificationService.hasDismissed('import-security-warning')) {
      if (
        !(await dialogService.confirm({
          title: 'Security Warning',
          message: `⚠️ Proceed with <strong>Caution</strong>!<br><br>
            <p>Importing a custom script into AGGR poses security risks and AGGR is not liable for any consequences; ensure you trust the source and understand the risks before proceeding.</p>`,
          ok: `Accept and Proceed`,
          requireScroll: true,
          html: true
        }))
      ) {
        throw new Error('Importazione annullata')
      }

      notificationService.dismiss('import-security-warning')
    }

    return json
  }

  async importPreset(file: File, presetType?: string) {
    const preset: Preset = await this.readImport(file)

    if (!preset.data) {
      throw new Error('Preset is empty')
    }

    const type = preset.name.split(':')[0]
    const isPresetAPane = Object.values(PaneType).includes(type as PaneType)

    if ([preset.type as string, type, presetType].includes('website')) {
      preset.data.locked = true
    }

    await workspacesService.savePreset(preset, presetType)

    if (isPresetAPane) {
      store.dispatch('panes/addPane', {
        type: preset.type,
        settings: preset.data,
        markets: preset.markets
      })
    }

    store.dispatch('app/showNotice', {
      title: `Imported ${preset.name} as preset for ${type}`,
      type: 'info'
    })

    return preset
  }

  async importWorkspace(file: File) {
    const workspace = await this.readImport(file)

    if (!workspace.id || !workspace.name || !workspace.states) {
      throw new Error('Unrecognized workspace file')
    }

    if (Object.keys(workspace.states).length === 0) {
      throw new Error('Workspace seems empty')
    }

    // the pane type is in the panes state, its settings in the state of its id
    const panes = workspace.states.panes?.panes || {}

    for (const paneId in panes) {
      if (panes[paneId].type === 'website' && workspace.states[paneId]) {
        workspace.states[paneId].locked = true
      }
    }

    if (
      (await workspacesService.getWorkspace(workspace.id)) &&
      !(await dialogService.confirm({
        message: `Workspace "${workspace.id}" already exists`,
        ok: 'Import anyway',
        cancel: 'Annuler'
      }))
    ) {
      return
    }

    if (
      await dialogService.openAsPromise(SettingsImportConfirmation, {
        workspace
      })
    ) {
      await workspacesService.addAndSetWorkspace(workspace)

      store.dispatch('app/showNotice', {
        title: `Imported workspace ${workspace.name}`,
        type: 'info'
      })

      return workspace
    }

    return null
  }

  async importIndicator(
    json: ExportedIndicator,
    { save = false, addToChart = false, openLibrary = false }
  ) {
    const name = json.name.replace(/^indicators?:/, '')
    const now = Date.now()
    let indicator: IndicatorSettings = {
      id: null,
      name,
      displayName: json.data.displayName || name,
      author: json.data.author || null,
      script: json.data.script || '',
      options:
        json.data.options || ({} as SeriesOptions<keyof SeriesOptionsMap>),
      description: json.data.description || null,
      createdAt: json.data.createdAt || now,
      updatedAt: json.data.updatedAt || json.data.createdAt || now,
      preview: json.data.preview || null
    }

    openLibrary =
      dialogService.mountedComponents['indicator-library'] || openLibrary

    if (save || openLibrary) {
      indicator = await workspacesService.saveIndicator(indicator)
    }

    if (indicator.id && json.data.presets) {
      for (const preset of json.data.presets) {
        await workspacesService.savePreset({
          ...preset,
          name: preset.name.replace(
            `:${json.data.libraryId}:`,
            `:${indicator.id}:`
          )
        })
      }
    }

    if (openLibrary) {
      if (!dialogService.isDialogOpened('indicator-library')) {
        dialogService.open(
          (await import('@/components/indicators/IndicatorLibraryDialog.vue'))
            .default,
          {},
          'indicator-library'
        )
      }

      const indicatorLibraryDialog =
        dialogService.mountedComponents['indicator-library']

      store.dispatch('app/showNotice', {
        title: `indicator "${indicator.id}" imported successfully`
      })

      if (indicatorLibraryDialog) {
        indicatorLibraryDialog.setSelection(indicator)
      }
    }

    if (addToChart) {
      const paneId = store.getters['panes/getFocusedPaneId']('chart')

      if (paneId) {
        store.dispatch(paneId + '/addIndicator', indicator)
      }
    }
  }

  async importAnything(file: File) {
    if (file.type === 'application/json' || file.type === 'text/plain') {
      const json = await this.readImport(file)

      if (json.formatName) {
        await this.importDatabase(file)
      } else if (json.type && json.data) {
        if (json.type === 'indicator' && json.name.split(':').length < 3) {
          this.importIndicator(json, {
            addToChart: true
          })
        } else {
          await this.importPreset(file)
        }
      } else {
        await this.importWorkspace(file)
      }
    }
  }

  async importDatabase(file) {
    if (
      !(await dialogService.confirm({
        message: `This action will override ALL your aggr data.`,
        ok: 'Yes override please',
        cancel: 'Cancel'
      })) ||
      !(await dialogService.confirm({
        message: `Are you sure ?`,
        ok: 'Proceed with import',
        cancel: 'Cancel'
      }))
    ) {
      return
    }

    await import('dexie')
    const { importDB } = await import('dexie-export-import')

    // before reset: a bad file must not wipe the current data
    const data = await renameDbExport(file, DB_NAME)

    await workspacesService.reset()

    const db = await importDB(data)
    const id = latestWorkspaceId(await db.table('workspaces').toArray())
    db.close()

    if (id) {
      localStorage.setItem(STORAGE_KEYS.workspace, id)
    }

    // the url still names a workspace of the previous database
    window.history.replaceState(
      null,
      '',
      workspacesService.urlStrategy === 'hash'
        ? window.location.pathname
        : import.meta.env.BASE_URL
    )
    window.location.reload()
  }
}

export default new ImportService()
