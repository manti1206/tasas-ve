import { useCallback, useEffect, useState } from 'react'
import { Linking } from 'react-native'
import appConfig from '../../app.json'
import { buscarActualizacion, type InfoActualizacion } from '../lib/actualizacion'

export interface UseActualizacionResult {
  versionActual: string
  info: InfoActualizacion | null
  descartado: boolean
  buscando: boolean
  mensaje: string | null
  verificarAhora: () => Promise<void>
  descargar: () => Promise<void>
  descartarBanner: () => void
}

const VERSION_ACTUAL = appConfig?.expo?.version || '1.0.0'

export function useActualizacion(): UseActualizacionResult {
  const [info, setInfo] = useState<InfoActualizacion | null>(null)
  const [descartado, setDescartado] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)

  // Comprobación silenciosa al abrir la app
  useEffect(() => {
    let activo = true
    ;(async () => {
      try {
        const res = await buscarActualizacion(VERSION_ACTUAL)
        if (!activo) return
        setInfo(res)
      } catch {
        // Silencioso al iniciar (sin conexión o repo aún sin releases públicos)
      }
    })()

    return () => {
      activo = false
    }
  }, [])

  const verificarAhora = useCallback(async () => {
    setBuscando(true)
    setMensaje(null)
    try {
      const res = await buscarActualizacion(VERSION_ACTUAL)
      setInfo(res)
      if (res.disponible) {
        setDescartado(false)
        setMensaje(`Nueva versión v${res.versionRemota} disponible.`)
      } else {
        setMensaje(`Ya tienes la última versión (v${VERSION_ACTUAL}).`)
      }
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo comprobar actualizaciones.')
    } finally {
      setBuscando(false)
    }
  }, [])

  const descargar = useCallback(async () => {
    if (!info) return
    const url = info.apkUrl ?? info.releaseUrl
    try {
      await Linking.openURL(url)
    } catch {
      setMensaje('No se pudo abrir el enlace de descarga.')
    }
  }, [info])

  const descartarBanner = useCallback(() => {
    setDescartado(true)
  }, [])

  return {
    versionActual: VERSION_ACTUAL,
    info,
    descartado,
    buscando,
    mensaje,
    verificarAhora,
    descargar,
    descartarBanner,
  }
}
