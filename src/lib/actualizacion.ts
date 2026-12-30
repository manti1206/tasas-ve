import { formatearNumeroVE } from './formato'

export const GITHUB_OWNER = 'manti1206'
export const GITHUB_REPO = 'tasas-ve'
export const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`

export interface InfoActualizacion {
  disponible: boolean
  versionActual: string
  versionRemota: string
  apkUrl: string | null
  releaseUrl: string
  tamanoBytes: number | null
  notas: string | null
}

interface GitHubAsset {
  name?: string
  browser_download_url?: string
  size?: number
}

interface GitHubRelease {
  tag_name?: string
  html_url?: string
  body?: string
  assets?: GitHubAsset[]
}

/**
 * Compara dos versiones tipo "1.0.2" o "v1.0.10".
 * Devuelve 1 si a > b, -1 si a < b, 0 si son iguales.
 */
export function compararVersiones(a: string, b: string): number {
  const pa = String(a ?? '')
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((s) => parseInt(s, 10) || 0)
  const pb = String(b ?? '')
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((s) => parseInt(s, 10) || 0)

  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0
    const vb = pb[i] ?? 0
    if (va > vb) return 1
    if (va < vb) return -1
  }
  return 0
}

export function formatearTamanoMB(bytes?: number | null): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null
  const mb = bytes / (1024 * 1024)
  return `${formatearNumeroVE(mb, 1, 1)} MB`
}

export async function buscarActualizacion(versionActual: string): Promise<InfoActualizacion> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)

  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    })

    if (!res.ok) {
      if (res.status === 404) {
        throw new Error('No se encontró ningún lanzamiento público todavía.')
      }
      throw new Error(`GitHub respondió ${res.status}`)
    }

    const data = (await res.json()) as GitHubRelease
    const versionRemota = String(data.tag_name ?? '')
      .replace(/^v/i, '')
      .trim()

    const apkAsset = (data.assets ?? []).find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk'),
    )
    const apkUrl = apkAsset?.browser_download_url ?? null
    const tamanoBytes = typeof apkAsset?.size === 'number' ? apkAsset.size : null
    const releaseUrl =
      data.html_url ?? `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`

    const disponible = Boolean(
      versionRemota && compararVersiones(versionRemota, versionActual) > 0 && apkUrl,
    )

    return {
      disponible,
      versionActual,
      versionRemota,
      apkUrl,
      releaseUrl,
      tamanoBytes,
      notas: data.body?.trim() ? data.body.trim() : null,
    }
  } finally {
    clearTimeout(timer)
  }
}
