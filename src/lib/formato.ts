/*
  Tasas VE · Utilidades de formato para Venezuela
  - Seguras en Hermes (Android/iOS) y Node.js con respaldo manual
    en caso de que `Intl` no tenga datos completos de `es-VE` o `America/Caracas`.
*/

const SIMBOLOS_MONEDA: Record<string, string> = {
  VES: 'Bs',
  USD: '$',
  EUR: '€',
  USDT: 'USDT',
}

function formatearNumeroManual(valor: number, minDec: number, maxDec: number): string {
  const negativo = valor < 0
  const abs = Math.abs(valor)
  const fijo = abs.toFixed(maxDec)
  let [ent, dec = ''] = fijo.split('.')

  if (maxDec > minDec) {
    while (dec.length > minDec && dec.endsWith('0')) {
      dec = dec.slice(0, -1)
    }
  }

  ent = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const cuerpo = dec.length > 0 ? `${ent},${dec}` : ent
  return negativo ? `-${cuerpo}` : cuerpo
}

export function formatearNumeroVE(valor: number, minDec = 2, maxDec = 2): string {
  if (!Number.isFinite(valor)) return '—'
  try {
    return new Intl.NumberFormat('es-VE', {
      minimumFractionDigits: minDec,
      maximumFractionDigits: maxDec,
    }).format(valor)
  } catch {
    return formatearNumeroManual(valor, minDec, maxDec)
  }
}

export function formatearTasa(valor: number): string {
  return formatearNumeroVE(valor, 4, 4)
}

export function formatearMonto(valor: number, codigo: string): string {
  const simbolo = SIMBOLOS_MONEDA[codigo] ?? codigo
  return `${simbolo} ${formatearNumeroVE(valor, 2, 2)}`
}

export function formatearFechaVE(iso: string): string {
  if (!iso) return ''
  const parts = iso.slice(0, 10).split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export function formatearHoraCaracas(iso: string): string {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return ''
  try {
    return new Intl.DateTimeFormat('es-VE', {
      timeZone: 'America/Caracas',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(fecha)
  } catch {
    // Respaldo determinístico UTC-4 (America/Caracas)
    const caracas = new Date(fecha.getTime() - 4 * 60 * 60 * 1000)
    const h24 = caracas.getUTCHours()
    const m = String(caracas.getUTCMinutes()).padStart(2, '0')
    const sufijo = h24 >= 12 ? 'p. m.' : 'a. m.'
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12
    return `${String(h12).padStart(2, '0')}:${m} ${sufijo}`
  }
}
