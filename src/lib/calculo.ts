import { formatearNumeroVE } from './formato'

/*
  UNA CALCULADORA QUE SABE DE MONEDAS

  La casa mueve bolívares, dólares, euros y USDT a la vez, y la pregunta que
  aparece a mitad de una llamada no es «cuál es la tasa» sino «cuánto es esto en
  aquello»: 300 $ en USDT, o 120 € más 80 $ menos 15,50 $ en bolívares, o lo que
  cuesta una compra con su IVA repartida entre tres.

  Por eso lee la cuenta entera —paréntesis, `*`, `/`, signos— y cuando no puede
  con algo lo dice en vez de aproximarlo.

  LAS MONEDAS TIENEN DIMENSIÓN, Y ESO NO ES PEDANTERÍA

  Cada valor lleva su exponente de dinero: `300 $` es dinero (1), `1,16` es un
  número suelto (0). Las operaciones lo arrastran:

    dinero + dinero → dinero          300 $ + 50 €
    dinero × número → dinero          300 $ × 1,16      (el IVA)
    dinero × dinero → dinero          10 $ × 2 €        (en la moneda izquierda)
    dinero ÷ número → dinero          (300 $ + 200 $) ÷ 2   (repartir)
    número ÷ dinero → dinero          100 ÷ 5 $         (en la moneda derecha)
    dinero ÷ dinero → número          1.000 $ ÷ 800 $ = 1,25   (una proporción)

  UN NÚMERO SIN MONEDA

  Sumando o restando, toma la moneda del otro lado: `300 $ + 50` son 350
  dólares, que es lo que quiere decir cualquiera. Multiplicando o dividiendo se
  queda como número suelto, que es lo que hace falta para el IVA o para
  repartir.

  TODO PASA POR BOLÍVARES

  Es la única moneda contra la que hay tasas registradas; no existe una tabla
  de pares. Euros → bolívares → USDT, con una conversión intermedia y sin
  inventar cruces que nadie anotó.
*/

export interface MonedaDef {
  codigo: 'VES' | 'USD' | 'EUR' | 'USDT'
  nombre: string
  simbolo: string
  decimales: number
}

export const MONEDAS_BASE: MonedaDef[] = [
  { codigo: 'VES', nombre: 'Bolívar', simbolo: 'Bs', decimales: 2 },
  { codigo: 'USD', nombre: 'Dólar', simbolo: '$', decimales: 2 },
  { codigo: 'EUR', nombre: 'Euro', simbolo: '€', decimales: 2 },
  { codigo: 'USDT', nombre: 'Tether', simbolo: 'USDT', decimales: 2 },
]

export function crearAliasMonedas(): Map<string, string> {
  const m = new Map<string, string>()
  for (const x of MONEDAS_BASE) {
    m.set(x.codigo.toUpperCase(), x.codigo)
    m.set(x.simbolo.toUpperCase(), x.codigo)
    m.set(x.nombre.toUpperCase(), x.codigo)
  }
  // Como lo escribe la gente
  m.set('BS', 'VES')
  m.set('BSS', 'VES')
  m.set('BOLIVAR', 'VES')
  m.set('BOLIVARES', 'VES')
  m.set('BOLÍVAR', 'VES')
  m.set('BOLÍVARES', 'VES')
  m.set('$', 'USD')
  m.set('DOLAR', 'USD')
  m.set('DOLARES', 'USD')
  m.set('DÓLAR', 'USD')
  m.set('DÓLARES', 'USD')
  m.set('€', 'EUR')
  m.set('EURO', 'EUR')
  m.set('EUROS', 'EUR')
  m.set('UST', 'USDT')
  m.set('TETHER', 'USDT')
  return m
}

export interface Valor {
  /** El monto llevado a bolívares. Para un número suelto, el número tal cual. */
  bs: number
  /** 0 = número suelto, 1 = dinero. Cualquier otra cosa es un error. */
  dim: number
  /** Con qué moneda se escribió, para poder ascender un número suelto. */
  moneda?: string
}

type Nodo =
  | { t: 'num'; valor: number; moneda?: string }
  | { t: 'op'; op: '+' | '-' | '*' | '/'; a: Nodo; b: Nodo }
  | { t: 'neg'; a: Nodo }

export class ErrorDeCuenta extends Error {}

// ---------------------------------------------------------------------------
// Trocear
// ---------------------------------------------------------------------------
type Ficha =
  | { t: 'num'; valor: number }
  | { t: 'moneda'; codigo: string }
  | { t: 'sig'; s: string }

/**
 * Coma o punto como decimal.
 *
 * En Venezuela se escribe `15,50` y el teclado numérico pone `15.50`. Cuando
 * aparecen los dos manda el último, que es el decimal en las dos convenciones:
 * `1.234,56` y `1,234.56` son el mismo número escrito por dos personas.
 */
function aNumero(crudo: string): number {
  const corte = Math.max(crudo.lastIndexOf(','), crudo.lastIndexOf('.'))
  if (corte === -1) return Number(crudo)
  return Number(crudo.slice(0, corte).replace(/[.,]/g, '') + '.' + crudo.slice(corte + 1))
}

/**
 * Cuántas letras hay que cambiar para pasar de una palabra a la otra.
 */
function distancia(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i)

  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(
        fila[j] + 1,
        nueva[j - 1] + 1,
        fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    fila = nueva
  }

  return fila[b.length]
}

/**
 * Qué moneda quiso escribir quien tecleó otra cosa.
 */
function parecida(palabra: string, alias: Map<string, string>): string | null {
  const busca = palabra.toUpperCase()
  let mejor: { codigo: string; d: number } | null = null

  for (const [clave, codigo] of alias) {
    if (clave.length > 6) continue

    const d = busca.startsWith(clave) || clave.startsWith(busca) ? 1 : distancia(busca, clave)
    if (d <= 1 && (!mejor || d < mejor.d)) mejor = { codigo, d }
  }

  return mejor?.codigo ?? null
}

function trocear(
  texto: string,
  alias: Map<string, string>,
  simbolo: (c: string) => string,
): Ficha[] {
  const fichas: Ficha[] = []
  let i = 0

  while (i < texto.length) {
    const c = texto[i]

    if (/\s/.test(c)) {
      i++
      continue
    }

    if ('+-*/()'.includes(c)) {
      fichas.push({ t: 'sig', s: c })
      i++
      continue
    }

    // Soportar × y ÷ además de * y /
    if (c === '×') {
      fichas.push({ t: 'sig', s: '*' })
      i++
      continue
    }
    if (c === '÷') {
      fichas.push({ t: 'sig', s: '/' })
      i++
      continue
    }
    if (c === '−') {
      fichas.push({ t: 'sig', s: '-' })
      i++
      continue
    }

    // El símbolo del euro y el del dólar no son letras.
    if (c === '$' || c === '€') {
      const codigo = alias.get(c)
      if (!codigo) throw new ErrorDeCuenta(`«${c}» no es una moneda del sistema.`)
      fichas.push({ t: 'moneda', codigo })
      i++
      continue
    }

    if (/[\d.,]/.test(c)) {
      let j = i
      while (j < texto.length && /[\d.,]/.test(texto[j])) j++
      const crudo = texto.slice(i, j)
      const valor = aNumero(crudo)
      if (!Number.isFinite(valor)) throw new ErrorDeCuenta(`«${crudo}» no es un número.`)
      fichas.push({ t: 'num', valor })
      i = j
      continue
    }

    if (/\p{L}/u.test(c)) {
      let j = i
      while (j < texto.length && /\p{L}/u.test(texto[j])) j++
      const palabra = texto.slice(i, j)
      const codigo = alias.get(palabra.toUpperCase())

      if (!codigo) {
        const cerca = parecida(palabra, alias)
        throw new ErrorDeCuenta(
          cerca
            ? `«${palabra}» no es una moneda. ¿Quiso escribir ${simbolo(cerca)}?`
            : `«${palabra}» no es una moneda del sistema.`,
        )
      }
      fichas.push({ t: 'moneda', codigo })
      i = j
      continue
    }

    throw new ErrorDeCuenta(`Sobra un «${c}» en la cuenta.`)
  }

  return fichas
}

// ---------------------------------------------------------------------------
// Leer la cuenta
// ---------------------------------------------------------------------------
function analizar(fichas: Ficha[]): Nodo {
  let i = 0

  const mirar = () => fichas[i]
  const esSigno = (s: string) => {
    const f = mirar()
    return f?.t === 'sig' && f.s === s
  }

  function expresion(): Nodo {
    let izq = termino()
    while (esSigno('+') || esSigno('-')) {
      const op = (fichas[i] as { s: string }).s as '+' | '-'
      i++
      izq = { t: 'op', op, a: izq, b: termino() }
    }
    return izq
  }

  function termino(): Nodo {
    let izq = unario()
    while (esSigno('*') || esSigno('/')) {
      const op = (fichas[i] as { s: string }).s as '*' | '/'
      i++
      izq = { t: 'op', op, a: izq, b: unario() }
    }
    return izq
  }

  function unario(): Nodo {
    if (esSigno('-')) {
      i++
      return { t: 'neg', a: unario() }
    }
    if (esSigno('+')) {
      i++
      return unario()
    }
    return primario()
  }

  function primario(): Nodo {
    if (esSigno('(')) {
      i++
      const dentro = expresion()
      if (!esSigno(')')) throw new ErrorDeCuenta('Falta cerrar un paréntesis.')
      i++
      return dentro
    }

    const f = mirar()
    if (f?.t !== 'num') throw new ErrorDeCuenta('Falta un número en la cuenta.')
    i++

    // La moneda va pegada detrás del número: `98,09 usdt`.
    const siguiente = mirar()
    if (siguiente?.t === 'moneda') {
      i++
      return { t: 'num', valor: f.valor, moneda: siguiente.codigo }
    }

    return { t: 'num', valor: f.valor }
  }

  const arbol = expresion()

  if (i < fichas.length) {
    const sobra = fichas[i]
    throw new ErrorDeCuenta(
      sobra.t === 'sig' && sobra.s === ')'
        ? 'Sobra un paréntesis cerrado.'
        : 'Sobra algo al final de la cuenta.',
    )
  }

  return arbol
}

// ---------------------------------------------------------------------------
// Calcular
// ---------------------------------------------------------------------------
function evaluar(n: Nodo, enBolivares: Map<string, number>, nombre: (c: string) => string): Valor {
  if (n.t === 'num') {
    if (!n.moneda) return { bs: n.valor, dim: 0 }

    const tasa = enBolivares.get(n.moneda)
    if (tasa === undefined) {
      throw new ErrorDeCuenta(`Falta la tasa de ${nombre(n.moneda)}.`)
    }
    return { bs: n.valor * tasa, dim: 1, moneda: n.moneda }
  }

  if (n.t === 'neg') {
    const a = evaluar(n.a, enBolivares, nombre)
    return { ...a, bs: -a.bs }
  }

  const a = evaluar(n.a, enBolivares, nombre)
  const b = evaluar(n.b, enBolivares, nombre)

  if (n.op === '+' || n.op === '-') {
    const signo = n.op === '+' ? 1 : -1

    if (a.dim === b.dim) {
      return { bs: a.bs + signo * b.bs, dim: a.dim, moneda: a.moneda ?? b.moneda }
    }

    // Un número suelto sumado a dinero toma la moneda del otro lado.
    const ascender = (suelto: Valor, dinero: Valor): Valor => {
      const tasa = enBolivares.get(dinero.moneda ?? '')
      if (tasa === undefined) throw new ErrorDeCuenta('Falta la tasa para esa suma.')
      return { bs: suelto.bs * tasa, dim: 1, moneda: dinero.moneda }
    }

    if (a.dim === 0 && b.dim === 1) {
      const sube = ascender(a, b)
      return { bs: sube.bs + signo * b.bs, dim: 1, moneda: b.moneda }
    }
    if (b.dim === 0 && a.dim === 1) {
      const sube = ascender(b, a)
      return { bs: a.bs + signo * sube.bs, dim: 1, moneda: a.moneda }
    }

    throw new ErrorDeCuenta('No se pueden sumar esas dos cosas.')
  }

  if (n.op === '*') {
    if (a.dim === 1 && b.dim === 1) {
      const monedaBase = a.moneda ?? b.moneda ?? 'VES'
      const tasaBase = enBolivares.get(monedaBase) ?? 1
      return { bs: (a.bs * b.bs) / tasaBase, dim: 1, moneda: monedaBase }
    }
    const dim = a.dim + b.dim
    return { bs: a.bs * b.bs, dim, moneda: a.moneda ?? b.moneda }
  }

  if (b.bs === 0) throw new ErrorDeCuenta('No se puede dividir entre cero.')

  if (a.dim === 0 && b.dim === 1) {
    const monedaBase = b.moneda ?? 'VES'
    const tasaBase = enBolivares.get(monedaBase) ?? 1
    const bEnMoneda = b.bs / tasaBase
    return { bs: (a.bs / bEnMoneda) * tasaBase, dim: 1, moneda: monedaBase }
  }

  const dim = a.dim - b.dim
  return { bs: a.bs / b.bs, dim, moneda: dim === 1 ? (a.moneda ?? b.moneda) : undefined }
}

// ---------------------------------------------------------------------------
// Devolver la cuenta escrita como se entendió
// ---------------------------------------------------------------------------
function escribir(n: Nodo, simbolo: (c: string) => string): string {
  const numero = (v: number) => formatearNumeroVE(v, 0, 4)

  if (n.t === 'num') {
    return n.moneda ? `${numero(n.valor)} ${simbolo(n.moneda)}` : numero(n.valor)
  }
  if (n.t === 'neg') return `−${escribir(n.a, simbolo)}`

  const signos = { '+': '+', '-': '−', '*': '×', '/': '÷' } as const
  const dentro = `${escribir(n.a, simbolo)} ${signos[n.op]} ${escribir(n.b, simbolo)}`

  return n.op === '+' || n.op === '-' ? `(${dentro})` : dentro
}

export interface Resultado {
  valor: Valor
  /** La cuenta tal como se entendió, para poder comprobarla de un vistazo. */
  comoSeLeyo: string
}

/**
 * Resuelve una cuenta con monedas.
 *
 * `enBolivares` lleva cuántos bolívares vale una unidad de cada moneda; el
 * bolívar contra sí mismo es 1. `alias` traduce lo que escribe la gente —`$`,
 * `bs`, `euros`— al código del catálogo.
 */
export function calcular(
  texto: string,
  alias: Map<string, string>,
  enBolivares: Map<string, number>,
  nombre: (c: string) => string,
  simbolo: (c: string) => string,
): Resultado | null {
  if (!texto.trim()) return null

  const fichas = trocear(texto, alias, simbolo)
  if (fichas.length === 0) return null

  const arbol = analizar(fichas)
  const valor = evaluar(arbol, enBolivares, nombre)

  if (!Number.isFinite(valor.bs)) throw new ErrorDeCuenta('La cuenta no da un número.')

  let leida = escribir(arbol, simbolo)
  if (arbol.t === 'op' && (arbol.op === '+' || arbol.op === '-')) {
    leida = leida.slice(1, -1)
  }

  return { valor, comoSeLeyo: leida }
}
