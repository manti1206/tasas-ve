import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

// Permite que Node 24 resuelva imports relativos sin extensión `.ts` (igual que Metro).
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith('file://')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL))
      const candidate = path.join(parentDir, `${specifier}.ts`)
      if (existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context)
      }
    }
    return nextResolve(specifier, context)
  },
})

const { MONEDAS_BASE, ErrorDeCuenta, calcular, crearAliasMonedas } = await import(
  '../src/lib/calculo.ts'
)
const { listarFeriadosSudeban, resolverDiaValorBcv } = await import(
  '../src/lib/calendarioBancario.ts'
)
const { compararVersiones } = await import('../src/lib/actualizacion.ts')

const alias = crearAliasMonedas()
const enBolivares = new Map([
  ['VES', 1],
  ['USD', 100],
  ['EUR', 110],
  ['USDT', 120],
])
const nombre = (c) => MONEDAS_BASE.find((m) => m.codigo === c)?.nombre ?? c
const simbolo = (c) => MONEDAS_BASE.find((m) => m.codigo === c)?.simbolo ?? c

const approx = (actual, expected, eps = 1e-6) => {
  assert.ok(
    Math.abs(actual - expected) < eps,
    `Esperado ${expected}, recibido ${actual}`,
  )
}

test('calculo: (300 $ + 120 €) / 3', () => {
  const res = calcular('(300 $ + 120 €) / 3', alias, enBolivares, nombre, simbolo)
  assert.ok(res)
  assert.equal(res.valor.dim, 1)
  approx(res.valor.bs, (300 * 100 + 120 * 110) / 3)
})

test('calculo: 850 usdt * 1,16', () => {
  const res = calcular('850 usdt * 1,16', alias, enBolivares, nombre, simbolo)
  assert.ok(res)
  assert.equal(res.valor.dim, 1)
  approx(res.valor.bs, 850 * 120 * 1.16)
})

test('calculo: separadores decimales mixtos 1.200,50 $ - 200.50 $', () => {
  const res = calcular('1.200,50 $ - 200.50 $', alias, enBolivares, nombre, simbolo)
  assert.ok(res)
  assert.equal(res.valor.dim, 1)
  approx(res.valor.bs, 1000 * 100)
})

test('calculo: 1000 $ / 800 $ devuelve proporción sin moneda', () => {
  const res = calcular('1000 $ / 800 $', alias, enBolivares, nombre, simbolo)
  assert.ok(res)
  assert.equal(res.valor.dim, 0)
  approx(res.valor.bs, 1.25)
})

test('calculo: 300 $ + 50 asciende el número suelto a dólares', () => {
  const res = calcular('300 $ + 50', alias, enBolivares, nombre, simbolo)
  assert.ok(res)
  assert.equal(res.valor.dim, 1)
  approx(res.valor.bs, 350 * 100)
})

test('calculo: multiplicar dinero por dinero y dividir numero entre dinero', () => {
  const m1 = calcular('10 $ * 2 $', alias, enBolivares, nombre, simbolo)
  assert.ok(m1)
  assert.equal(m1.valor.dim, 1)
  approx(m1.valor.bs, 20 * 100)

  const m2 = calcular('10 $ * 2 €', alias, enBolivares, nombre, simbolo)
  assert.ok(m2)
  assert.equal(m2.valor.dim, 1)
  approx(m2.valor.bs, 22 * 100)

  const d1 = calcular('100 / 5 $', alias, enBolivares, nombre, simbolo)
  assert.ok(d1)
  assert.equal(d1.valor.dim, 1)
  approx(d1.valor.bs, 20 * 100)
})

test('calculo: errores dimensionales y de sintaxis', () => {
  assert.throws(
    () => calcular('10 $ / 0', alias, enBolivares, nombre, simbolo),
    ErrorDeCuenta,
  )
  assert.throws(
    () => calcular('100 bsb', alias, enBolivares, nombre, simbolo),
    (err) => err instanceof ErrorDeCuenta && err.message.includes('Bs'),
  )
  assert.throws(
    () => calcular('(300 $ + 50 €', alias, enBolivares, nombre, simbolo),
    ErrorDeCuenta,
  )
})

test('calendarioBancario: lunes bancario 2026-11-23 rige martes 2026-11-24', () => {
  const info = resolverDiaValorBcv('2026-11-23')
  assert.equal(info.esBancario, true)
  assert.equal(info.fechaValor, '2026-11-24')
  assert.equal(info.diaValorNombre, 'Martes')
})

test('calendarioBancario: sábado 2026-11-21 salta lunes bancario hasta martes 2026-11-24', () => {
  const info = resolverDiaValorBcv('2026-11-21')
  assert.equal(info.esFinDeSemana, true)
  assert.equal(info.fechaValor, '2026-11-24')
  assert.equal(info.diaValorNombre, 'Martes')
})

test('calendarioBancario: listarFeriadosSudeban(2026) ordenado y completo', () => {
  const lista = listarFeriadosSudeban(2026)
  assert.ok(lista.length > 15)
  for (let i = 0; i < lista.length; i++) {
    assert.ok(lista[i].diaNombre)
    assert.ok(lista[i].fechaEfectivaBcv)
    if (i > 0) {
      assert.ok(lista[i - 1].fecha.localeCompare(lista[i].fecha) <= 0)
    }
  }
})

test('calculo: operadores Unicode (×, ÷, −)', () => {
  const r1 = calcular('(300 $ + 120 €) ÷ 3', alias, enBolivares, nombre, simbolo)
  assert.ok(r1)
  approx(r1.valor.bs, (300 * 100 + 120 * 110) / 3)

  const r2 = calcular('850 USDT × 1,16 − 50 $', alias, enBolivares, nombre, simbolo)
  assert.ok(r2)
  approx(r2.valor.bs, 850 * 120 * 1.16 - 50 * 100)
})

test('actualizacion: compararVersiones', () => {
  assert.equal(compararVersiones('1.0.2', '1.0.0'), 1)
  assert.equal(compararVersiones('v1.0.10', 'v1.0.2'), 1)
  assert.equal(compararVersiones('1.0.2', '1.0.2'), 0)
  assert.equal(compararVersiones('1.0.1', '1.0.2'), -1)
  assert.equal(compararVersiones('2.0.0', '1.9.9'), 1)
})
