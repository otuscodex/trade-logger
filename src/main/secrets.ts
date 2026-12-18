import { Entry } from '@napi-rs/keyring'
import { APP_NAME } from '../shared/edition'

// La clave de la API de Claude se guarda en el Administrador de credenciales de Windows
// (cifrada con el usuario de Windows). Nunca va a ficheros, logs ni a la interfaz.
const SERVICE = APP_NAME
const ACCOUNT = 'anthropic-api-key'

const entry = (): Entry => new Entry(SERVICE, ACCOUNT)

export function readApiKey(): string | null {
  try {
    return entry().getPassword()
  } catch {
    return null
  }
}

export function saveApiKey(key: string): void {
  entry().setPassword(key)
}

export function deleteApiKey(): void {
  try {
    entry().deletePassword()
  } catch {
    // Si no existía, no pasa nada.
  }
}

// Solo lo necesario para que la interfaz muestre que hay una clave, sin exponerla.
export function maskedApiKey(): string | null {
  const key = readApiKey()
  return key ? `${key.slice(0, 7)}…${key.slice(-4)}` : null
}
