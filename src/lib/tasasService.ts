import { Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { resolverDiaValorBcv, ymdCaracas } from './calendarioBancario'

/*
  Tasas VE · Servicio autónomo de tasas (sin Supabase ni login)
  - USD BCV: ve.dolarapi.com/v1/dolares/oficial
  - EUR BCV: ve.dolarapi.com/v1/euros/oficial
  - USDT P2P: p2p.binance.com (mediana SELL / BUY, directo desde el dispositivo)
  - Caché offline persistente en AsyncStorage + soporte de tasa manual opcional.
*/

const STORAGE_TASAS_KEY = '@tasas_ve:tasas_v1'
const STORAGE_MANUAL_KEY = '@tasas_ve:manual_v1'

const DOLARAPI: Record<'USD' | 'EUR', string> = {
  USD: 'https://ve.dolarapi.com/v1/dolares/oficial',
  EUR: 'https://ve.dolarapi.com/v1/euros/oficial',
}

const BINANCE_P2P_URL = 'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search'

export type CodigoMonedaTasa = 'USD' | 'EUR' | 'USDT'

export interface TasaItem {
  codigo: CodigoMonedaTasa
  valor: number
  fecha: string // ISO string
  fuente: 'BCV' | 'BINANCE_P2P' | 'MANUAL'
  vigente: boolean
  esBancario?: boolean
  motivoBancario?: string | null
  diaValorNombre?: string
  fechaValor?: string
  /** Solo USDT: mediana de anuncios de venta y compra */
  venta?: number | null
  compra?: number | null
}

export interface TasasManuales {
  USD?: number
  EUR?: number
  USDT?: number
}

export interface EstadoTasas {
  tasas: Partial<Record<CodigoMonedaTasa, TasaItem>>
  manuales: TasasManuales
  actualizadoEn: string | null
  errores: Partial<Record<CodigoMonedaTasa, string>>
}

interface RespuestaDolarApi {
  promedio: number | null
  compra: number | null
  venta: number | null
  fechaActualizacion: string
}

interface AnuncioBinance {
  adv?: { price?: string }
}

async function fetchConTimeout(
  url: string,
  options: RequestInit = {},
  ms = 8000,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null
  const orden = [...valores].sort((a, b) => a - b)
  const medio = Math.floor(orden.length / 2)
  return orden.length % 2 === 1 ? orden[medio] : (orden[medio - 1] + orden[medio]) / 2
}

async function consultarDolarApi(codigo: 'USD' | 'EUR'): Promise<TasaItem> {
  const respuesta = await fetchConTimeout(DOLARAPI[codigo], {
    headers: { Accept: 'application/json' },
  })

  if (!respuesta.ok) {
    throw new Error(`La fuente de ${codigo} respondió ${respuesta.status}`)
  }

  const datos = (await respuesta.json()) as RespuestaDolarApi
  const valor = datos.promedio ?? datos.venta ?? datos.compra

  if (valor === null || !Number.isFinite(valor) || valor <= 0) {
    throw new Error(`La fuente no devolvió una tasa válida para ${codigo}`)
  }

  const fechaObj = new Date(datos.fechaActualizacion)
  const fechaIso = Number.isNaN(fechaObj.getTime()) ? new Date().toISOString() : fechaObj.toISOString()
  const hoyCaracas = ymdCaracas(new Date())
  const fechaCaracas = ymdCaracas(fechaIso)
  const info = resolverDiaValorBcv(hoyCaracas)

  const vigente =
    fechaCaracas === hoyCaracas ||
    (info.esBancario &&
      (fechaCaracas === hoyCaracas ||
        fechaCaracas >= info.fechaHoy ||
        fechaCaracas === info.fechaValor)) ||
    (info.esFinDeSemana &&
      (fechaCaracas === hoyCaracas ||
        fechaCaracas >= info.fechaHoy ||
        fechaCaracas === info.fechaValor))

  return {
    codigo,
    valor: Math.round(valor * 10000) / 10000,
    fecha: fechaIso,
    fuente: 'BCV',
    vigente,
    esBancario: info.esBancario,
    motivoBancario: info.infoFeriado?.motivo ?? (info.esFinDeSemana ? 'Fin de semana' : null),
    diaValorNombre: info.diaValorNombre,
    fechaValor: info.fechaValor,
  }
}

async function ladoBinance(tradeType: 'SELL' | 'BUY', filas = 10): Promise<number | null> {
  const respuesta = await fetchConTimeout(BINANCE_P2P_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      asset: 'USDT',
      fiat: 'VES',
      tradeType,
      page: 1,
      rows: filas,
      payTypes: [],
      countries: [],
      proMerchantAds: false,
      publisherType: null,
    }),
  })

  if (!respuesta.ok) {
    throw new Error(`Binance respondió ${respuesta.status}`)
  }

  const cuerpo = (await respuesta.json()) as { data?: AnuncioBinance[] }
  const precios = (cuerpo.data ?? [])
    .map((a) => Number(a.adv?.price))
    .filter((n) => Number.isFinite(n) && n > 0)

  return mediana(precios)
}

async function consultarBinanceUsdt(filas = 10): Promise<TasaItem> {
  if (Platform.OS === 'web') {
    throw new Error('Disponible en la app Android (en navegador usa tasa manual)')
  }

  const [venta, compra] = await Promise.all([
    ladoBinance('SELL', filas).catch(() => null),
    ladoBinance('BUY', filas).catch(() => null),
  ])

  if (venta === null && compra === null) {
    throw new Error('Binance no devolvió anuncios utilizables')
  }

  const valor =
    venta !== null && compra !== null ? (venta + compra) / 2 : (venta ?? compra)!

  return {
    codigo: 'USDT',
    valor: Math.round(valor * 10000) / 10000,
    venta: venta !== null ? Math.round(venta * 10000) / 10000 : null,
    compra: compra !== null ? Math.round(compra * 10000) / 10000 : null,
    fecha: new Date().toISOString(),
    fuente: 'BINANCE_P2P',
    vigente: true,
  }
}

interface CachePayload {
  tasas: Partial<Record<CodigoMonedaTasa, TasaItem>>
  actualizadoEn: string | null
}

async function leerManuales(): Promise<TasasManuales> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_MANUAL_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as TasasManuales
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

async function escribirManuales(manuales: TasasManuales): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_MANUAL_KEY, JSON.stringify(manuales))
  } catch {
    // Ignorar error de almacenamiento
  }
}

export async function cargarCacheTasas(): Promise<EstadoTasas> {
  const [rawTasas, manuales] = await Promise.all([
    AsyncStorage.getItem(STORAGE_TASAS_KEY).catch(() => null),
    leerManuales(),
  ])

  let tasas: Partial<Record<CodigoMonedaTasa, TasaItem>> = {}
  let actualizadoEn: string | null = null

  if (rawTasas) {
    try {
      const parsed = JSON.parse(rawTasas) as CachePayload
      if (parsed?.tasas && typeof parsed.tasas === 'object') {
        tasas = parsed.tasas
        actualizadoEn = parsed.actualizadoEn ?? null
      }
    } catch {
      // Caché corrupto, se ignora
    }
  }

  return { tasas, manuales, actualizadoEn, errores: {} }
}

export async function obtenerTasasEnVivo(
  prevTasas: Partial<Record<CodigoMonedaTasa, TasaItem>> = {},
): Promise<EstadoTasas> {
  const [resUsd, resEur, resUsdt, manuales] = await Promise.all([
    consultarDolarApi('USD').then(
      (ok) => ({ ok, err: null as string | null }),
      (e: unknown) => ({ ok: null as TasaItem | null, err: e instanceof Error ? e.message : String(e) }),
    ),
    consultarDolarApi('EUR').then(
      (ok) => ({ ok, err: null as string | null }),
      (e: unknown) => ({ ok: null as TasaItem | null, err: e instanceof Error ? e.message : String(e) }),
    ),
    consultarBinanceUsdt(10).then(
      (ok) => ({ ok, err: null as string | null }),
      (e: unknown) => ({ ok: null as TasaItem | null, err: e instanceof Error ? e.message : String(e) }),
    ),
    leerManuales(),
  ])

  const tasas: Partial<Record<CodigoMonedaTasa, TasaItem>> = { ...prevTasas }
  const errores: Partial<Record<CodigoMonedaTasa, string>> = {}
  let alMenosUna = false

  if (resUsd.ok) {
    tasas.USD = resUsd.ok
    alMenosUna = true
  } else if (resUsd.err) {
    errores.USD = resUsd.err
  }

  if (resEur.ok) {
    tasas.EUR = resEur.ok
    alMenosUna = true
  } else if (resEur.err) {
    errores.EUR = resEur.err
  }

  if (resUsdt.ok) {
    tasas.USDT = resUsdt.ok
    alMenosUna = true
  } else if (resUsdt.err) {
    errores.USDT = resUsdt.err
  }

  const actualizadoEn = alMenosUna ? new Date().toISOString() : null

  if (alMenosUna) {
    const payload: CachePayload = { tasas, actualizadoEn }
    await AsyncStorage.setItem(STORAGE_TASAS_KEY, JSON.stringify(payload)).catch(() => undefined)
  }

  return { tasas, manuales, actualizadoEn, errores }
}

export async function guardarTasaManual(
  codigo: CodigoMonedaTasa,
  valor: number,
): Promise<TasasManuales> {
  const actual = await leerManuales()
  if (!Number.isFinite(valor) || valor <= 0) {
    return actual
  }
  const siguiente: TasasManuales = {
    ...actual,
    [codigo]: Math.round(valor * 10000) / 10000,
  }
  await escribirManuales(siguiente)
  return siguiente
}

export async function limpiarTasaManual(codigo: CodigoMonedaTasa): Promise<TasasManuales> {
  const actual = await leerManuales()
  const siguiente: TasasManuales = { ...actual }
  delete siguiente[codigo]
  await escribirManuales(siguiente)
  return siguiente
}

/** Construye el mapa de bolívares por unidad respetando cualquier tasa manual activa. */
export function construirMapaEnBolivares(
  tasas: Partial<Record<CodigoMonedaTasa, TasaItem>>,
  manuales: TasasManuales,
): Map<string, number> {
  const mapa = new Map<string, number>([['VES', 1]])
  const codigos: CodigoMonedaTasa[] = ['USD', 'EUR', 'USDT']
  for (const codigo of codigos) {
    const manual = manuales[codigo]
    if (manual !== undefined && Number.isFinite(manual) && manual > 0) {
      mapa.set(codigo, manual)
    } else if (tasas[codigo]?.valor) {
      mapa.set(codigo, tasas[codigo]!.valor)
    }
  }
  return mapa
}
