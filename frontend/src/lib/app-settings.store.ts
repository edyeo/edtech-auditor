import { useSyncExternalStore } from 'react'
import { createStore } from '@/lib/create-store'

export type AppSettings = {
  /** Show the page-memo card beside the question card on the study screens. */
  showMemoCard: boolean
}

const STORAGE_KEY = 'app-settings'
const DEFAULT_SETTINGS: AppSettings = { showMemoCard: true }

function load(): AppSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<AppSettings>
    return { showMemoCard: typeof raw.showMemoCard === 'boolean' ? raw.showMemoCard : DEFAULT_SETTINGS.showMemoCard }
  } catch {
    return DEFAULT_SETTINGS
  }
}

/** Device-local display settings (kept in localStorage; they are not learner data). */
const settingsStore = createStore<AppSettings>(load())

export function updateAppSettings(change: Partial<AppSettings>): void {
  settingsStore.update((current) => ({ ...current, ...change }))
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settingsStore.getSnapshot()))
  } catch {
    // Storage full or blocked: the setting still applies until the page is closed.
  }
}

export function useAppSettings(): AppSettings {
  return useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot)
}
