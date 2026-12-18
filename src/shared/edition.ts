// Edición de la app, fijada al compilar (TRADE_LOGGER_BETA=1 → Beta).
// La Beta se instala junto a la normal con nombre, datos, clave y actualizaciones propios.
declare const __BETA__: boolean

export const IS_BETA: boolean = __BETA__
export const APP_NAME = IS_BETA ? 'Trade Logger Beta' : 'Trade Logger'
