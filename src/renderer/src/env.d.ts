import type { AppApi } from '../../preload'

declare global {
  interface Window {
    trades: AppApi
  }
}

export {}
