// Chrome, Edge and Android tell the page when it can be installed like an app. This happens before React has
// started, so the event is kept here.
import { useSyncExternalStore } from 'react'

type InstallEvent = Event & { prompt: () => Promise<void> }

let offer: InstallEvent | null = null
let onChange = () => {}

function setOffer(event: InstallEvent | null) {
  offer = event
  onChange()
}

export function prepareInstall() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    setOffer(event as InstallEvent)
  })
  window.addEventListener('appinstalled', () => setOffer(null))
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {}) // the app also works without it
  }
}

function subscribe(listener: () => void) {
  onChange = listener
  return () => {
    onChange = () => {}
  }
}

export const useInstallOffer = () => useSyncExternalStore(subscribe, () => offer)

export async function install() {
  await offer?.prompt()
  setOffer(null)
}

export const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches ?? false

function watchOnline(listener: () => void) {
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

export const useOnline = () => useSyncExternalStore(watchOnline, () => navigator.onLine)
