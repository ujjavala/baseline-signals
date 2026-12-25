export type StorageMode = 'sqlite' | 'session'

const storagePreferenceKey = 'baseline.storage-mode'

declare const __VERCEL_DEPLOYMENT__: boolean

export const isVercelDeployment = __VERCEL_DEPLOYMENT__

export function getStorageMode(): StorageMode {
  if (isVercelDeployment) return 'session'
  try {
    return window.localStorage.getItem(storagePreferenceKey) === 'session' ? 'session' : 'sqlite'
  } catch {
    return 'sqlite'
  }
}

export function setStorageMode(mode: StorageMode): StorageMode {
  if (isVercelDeployment) return 'session'
  try {
    window.localStorage.setItem(storagePreferenceKey, mode)
  } catch {
    throw new Error('Storage preferences are unavailable in this browser.')
  }
  return mode
}