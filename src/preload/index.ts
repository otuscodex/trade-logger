import { contextBridge, ipcRenderer } from 'electron'
import type { Paths } from '../main/workspace'
import type { PositionsResult } from '../main/positions'
import type { BuyInput, DividendInput, LotPatch, PositionPatch, SellInput, SplitInput, CapitalReturnInput, SecurityInput, SecurityPatch } from '../shared/positions'
import type { InterpretResult, KeyStatus, SaveKeyResult } from '../shared/assistant'
import type { DetailsResult, LookupResult, PricesState, QuotesResult, RateResult, SearchResult } from '../shared/prices'
import type { FigiSearchResult, ResolveResult } from '../shared/markets'
import type { ResolveInput } from '../main/priceSource'
import type { AppSettings, SettingsPatch } from '../shared/settings'
import type { DataFileView } from '../shared/dev'
import type { HistoryResult } from '../shared/history'
import type { FileActionResult, InspectResult, RestoreResult } from '../shared/backup'
import type { ExportResult } from '../main/tax'
import type { ApplyImportResult, ChooseResult, InterpretImportResult } from '../main/importer'
import type { ImportHolding, ImportMovement, ImportSecurity, ImportSheetRole } from '../shared/importer'

const api = {
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('app:open-external', url),
  getUpdateStatus: (): Promise<unknown> => ipcRenderer.invoke('update:get-status'),
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke('update:check'),
  installUpdate: (): Promise<void> => ipcRenderer.invoke('update:install'),
  getPaths: (): Promise<Paths> => ipcRenderer.invoke('paths:get'),
  useSuggestedWorkspace: (): Promise<Paths> => ipcRenderer.invoke('workspace:use-suggested'),
  chooseWorkspace: (): Promise<Paths> => ipcRenderer.invoke('workspace:choose'),
  openPath: (which: 'install' | 'data'): Promise<void> => ipcRenderer.invoke('paths:open', which),
  listPositions: (): Promise<PositionsResult> => ipcRenderer.invoke('positions:list'),
  buy: (input: BuyInput): Promise<PositionsResult> => ipcRenderer.invoke('positions:buy', input),
  sell: (input: SellInput): Promise<PositionsResult> => ipcRenderer.invoke('positions:sell', input),
  updateLot: (positionId: string, lotId: string, patch: LotPatch): Promise<PositionsResult> =>
    ipcRenderer.invoke('positions:update-lot', positionId, lotId, patch),
  updatePosition: (positionId: string, patch: PositionPatch): Promise<PositionsResult> =>
    ipcRenderer.invoke('positions:update-position', positionId, patch),
  addDividend: (input: DividendInput): Promise<PositionsResult> => ipcRenderer.invoke('positions:add-dividend', input),
  updateDividend: (dividendId: string, input: DividendInput): Promise<PositionsResult> =>
    ipcRenderer.invoke('positions:update-dividend', dividendId, input),
  deleteDividend: (positionId: string, dividendId: string): Promise<PositionsResult> =>
    ipcRenderer.invoke('positions:delete-dividend', positionId, dividendId),
  addCapitalReturn: (input: CapitalReturnInput): Promise<PositionsResult> => ipcRenderer.invoke('positions:add-capital-return', input),
  deleteCapitalReturn: (positionId: string, id: string): Promise<PositionsResult> =>
    ipcRenderer.invoke('positions:delete-capital-return', positionId, id),
  addSplit: (input: SplitInput): Promise<PositionsResult> => ipcRenderer.invoke('positions:add-split', input),
  undoLastSplit: (positionId: string): Promise<PositionsResult> => ipcRenderer.invoke('positions:undo-split', positionId),
  deleteLot: (positionId: string, lotId: string): Promise<PositionsResult> =>
    ipcRenderer.invoke('positions:delete-lot', positionId, lotId),
  undoLastSale: (positionId: string): Promise<PositionsResult> =>
    ipcRenderer.invoke('positions:undo-sale', positionId),
  getPrices: (): Promise<PricesState> => ipcRenderer.invoke('prices:get'),
  refreshPrices: (symbols: string[]): Promise<PricesState> => ipcRenderer.invoke('prices:refresh', symbols),
  lookupTicker: (symbol: string): Promise<LookupResult> => ipcRenderer.invoke('prices:lookup', symbol),
  searchSecurities: (query: string): Promise<SearchResult> => ipcRenderer.invoke('prices:search', query),
  getHistory: (symbol: string, from: string, currency: string, interval: '1d' | '1wk' = '1d'): Promise<HistoryResult> =>
    ipcRenderer.invoke('prices:history', symbol, from, currency, interval),
  usePrimaryMarkets: (): Promise<PositionsResult | null> => ipcRenderer.invoke('securities:use-primary-markets'),
  searchByName: (query: string): Promise<FigiSearchResult> => ipcRenderer.invoke('securities:search-name', query),
  getQuotes: (symbols: string[]): Promise<QuotesResult> => ipcRenderer.invoke('prices:quotes', symbols),
  resolveListing: (input: ResolveInput): Promise<ResolveResult> => ipcRenderer.invoke('securities:resolve-listing', input),
  getDetails: (symbol: string): Promise<DetailsResult> => ipcRenderer.invoke('prices:details', symbol),
  addSecurity: (input: SecurityInput): Promise<PositionsResult> => ipcRenderer.invoke('securities:add', input),
  updateSecurity: (securityId: string, patch: SecurityPatch): Promise<PositionsResult> =>
    ipcRenderer.invoke('securities:update', securityId, patch),
  setSecurityHidden: (securityId: string, hidden: boolean): Promise<PositionsResult> =>
    ipcRenderer.invoke('securities:set-hidden', securityId, hidden),
  deleteSecurity: (securityId: string): Promise<PositionsResult> => ipcRenderer.invoke('securities:delete', securityId),
  ecbRate: (currency: string, date: string): Promise<RateResult> => ipcRenderer.invoke('fx:ecb', currency, date),
  interpret: (text: string): Promise<InterpretResult> => ipcRenderer.invoke('assistant:interpret', text),
  getKeyStatus: (): Promise<KeyStatus> => ipcRenderer.invoke('assistant:key-status'),
  saveKey: (key: string): Promise<SaveKeyResult> => ipcRenderer.invoke('assistant:save-key', key),
  deleteKey: (): Promise<KeyStatus> => ipcRenderer.invoke('assistant:delete-key'),
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  setSettings: (patch: SettingsPatch): Promise<AppSettings> => ipcRenderer.invoke('settings:set', patch),
  getDataFiles: (): Promise<DataFileView[]> => ipcRenderer.invoke('dev:data-files'),
  exportCsv: (): Promise<FileActionResult> => ipcRenderer.invoke('data:export-csv'),
  createBackup: (): Promise<FileActionResult> => ipcRenderer.invoke('backup:create'),
  inspectBackup: (): Promise<InspectResult> => ipcRenderer.invoke('backup:inspect'),
  restoreBackup: (): Promise<RestoreResult> => ipcRenderer.invoke('backup:restore'),
  cancelBackup: (): Promise<void> => ipcRenderer.invoke('backup:cancel'),
  exportTax: (year: number, format: 'csv' | 'pdf'): Promise<ExportResult> => ipcRenderer.invoke('tax:export', year, format),
  chooseImportFile: (): Promise<ChooseResult> => ipcRenderer.invoke('import:choose'),
  interpretImport: (): Promise<InterpretImportResult> => ipcRenderer.invoke('import:interpret'),
  cancelImportInterpretation: (): Promise<void> => ipcRenderer.invoke('import:cancel'),
  applyImport: (input: {
    sheets: ImportSheetRole[]
    holdings: ImportHolding[]
    movements: ImportMovement[]
    options: { fee: number; securities: Record<string, ImportSecurity> }
  }): Promise<ApplyImportResult> => ipcRenderer.invoke('import:apply', input),
  discardImport: (): Promise<void> => ipcRenderer.invoke('import:discard'),
  onUpdateStatus: (cb: (status: unknown) => void): (() => void) => {
    const listener = (_e: unknown, status: unknown): void => cb(status)
    ipcRenderer.on('update:status', listener)
    return () => ipcRenderer.removeListener('update:status', listener)
  }
}

contextBridge.exposeInMainWorld('trades', api)

export type AppApi = typeof api
