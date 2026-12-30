import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sincronizarCalendarioBancarioApi } from '../lib/calendarioBancario'
import {
  cargarCacheTasas,
  construirMapaEnBolivares,
  guardarTasaManual,
  limpiarTasaManual,
  obtenerTasasEnVivo,
  type CodigoMonedaTasa,
  type TasaItem,
  type TasasManuales,
} from '../lib/tasasService'

export interface UseTasasResult {
  tasas: Partial<Record<CodigoMonedaTasa, TasaItem>>
  manuales: TasasManuales
  enBolivares: Map<string, number>
  actualizadoEn: string | null
  cargando: boolean
  refrescando: boolean
  offline: boolean
  errores: Partial<Record<CodigoMonedaTasa, string>>
  actualizar: (silencioso?: boolean) => Promise<void>
  fijarManual: (codigo: CodigoMonedaTasa, valor: number) => Promise<void>
  restaurarAutomatica: (codigo: CodigoMonedaTasa) => Promise<void>
  valorActivo: (codigo: CodigoMonedaTasa) => number | undefined
  esManual: (codigo: CodigoMonedaTasa) => boolean
}

export function useTasas(): UseTasasResult {
  const [tasas, setTasas] = useState<Partial<Record<CodigoMonedaTasa, TasaItem>>>({})
  const [manuales, setManuales] = useState<TasasManuales>({})
  const [actualizadoEn, setActualizadoEn] = useState<string | null>(null)
  const [errores, setErrores] = useState<Partial<Record<CodigoMonedaTasa, string>>>({})
  const [cargando, setCargando] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const tasasRef = useRef<Partial<Record<CodigoMonedaTasa, TasaItem>>>({})

  useEffect(() => {
    tasasRef.current = tasas
  }, [tasas])

  const actualizar = useCallback(async (silencioso = false) => {
    if (!silencioso) setRefrescando(true)
    try {
      const estado = await obtenerTasasEnVivo(tasasRef.current)
      setTasas(estado.tasas)
      tasasRef.current = estado.tasas
      setManuales(estado.manuales)
      if (estado.actualizadoEn) {
        setActualizadoEn(estado.actualizadoEn)
      }
      setErrores(estado.errores)
    } finally {
      if (!silencioso) setRefrescando(false)
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    let activo = true
    ;(async () => {
      const cache = await cargarCacheTasas()
      if (!activo) return
      setTasas(cache.tasas)
      tasasRef.current = cache.tasas
      setManuales(cache.manuales)
      setActualizadoEn(cache.actualizadoEn)
      if (Object.keys(cache.tasas).length > 0) {
        setCargando(false)
      }
      await Promise.all([
        actualizar(true),
        sincronizarCalendarioBancarioApi().catch(() => undefined),
      ])
    })()

    return () => {
      activo = false
    }
  }, [actualizar])

  const fijarManual = useCallback(async (codigo: CodigoMonedaTasa, valor: number) => {
    const siguientes = await guardarTasaManual(codigo, valor)
    setManuales(siguientes)
  }, [])

  const restaurarAutomatica = useCallback(async (codigo: CodigoMonedaTasa) => {
    const siguientes = await limpiarTasaManual(codigo)
    setManuales(siguientes)
  }, [])

  const enBolivares = useMemo(() => construirMapaEnBolivares(tasas, manuales), [tasas, manuales])

  const valorActivo = useCallback(
    (codigo: CodigoMonedaTasa) => {
      const m = manuales[codigo]
      if (m !== undefined && Number.isFinite(m) && m > 0) return m
      return tasas[codigo]?.valor
    },
    [manuales, tasas],
  )

  const esManual = useCallback(
    (codigo: CodigoMonedaTasa) => {
      const m = manuales[codigo]
      return m !== undefined && Number.isFinite(m) && m > 0
    },
    [manuales],
  )

  const offline = Object.keys(errores).length === 3 && Object.keys(tasas).length > 0

  return {
    tasas,
    manuales,
    enBolivares,
    actualizadoEn,
    cargando,
    refrescando,
    offline,
    errores,
    actualizar,
    fijarManual,
    restaurarAutomatica,
    valorActivo,
    esManual,
  }
}
