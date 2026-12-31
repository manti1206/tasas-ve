import { type ComponentRef, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { colors } from '../theme'
import {
  ErrorDeCuenta,
  MONEDAS_BASE,
  calcular,
  crearAliasMonedas,
  type MonedaDef,
  type Resultado,
} from '../lib/calculo'
import { resolverDiaValorBcv } from '../lib/calendarioBancario'
import { formatearMonto, formatearNumeroVE, formatearTasa } from '../lib/formato'
import type { UseTasasResult } from '../hooks/useTasas'

const EJEMPLOS = ['(300 $ + 120 €) ÷ 3', '850 USDT × 1,16', '1200 $ − 340,50 €']

const MONEDAS_TECLAS: Array<{ token: string; sub: string }> = [
  { token: '$', sub: 'USD' },
  { token: '€', sub: 'EUR' },
  { token: 'USDT', sub: 'P2P' },
  { token: 'Bs', sub: 'VES' },
]

interface CalculadoraScreenProps {
  estado: UseTasasResult
  onIrSudeban: () => void
  onIrTasas: () => void
}

export function CalculadoraScreen({
  estado,
  onIrSudeban,
  onIrTasas,
}: CalculadoraScreenProps) {
  const [texto, setTexto] = useState('')
  const [destino, setDestino] = useState<MonedaDef['codigo']>('VES')
  const [tecladoSistema, setTecladoSistema] = useState(false)
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<ComponentRef<typeof TextInput> | null>(null)

  const alias = useMemo(() => crearAliasMonedas(), [])
  const infoDia = useMemo(() => resolverDiaValorBcv(new Date()), [])

  const simbolo = (c: string) => MONEDAS_BASE.find((m) => m.codigo === c)?.simbolo ?? c
  const nombre = (c: string) => MONEDAS_BASE.find((m) => m.codigo === c)?.nombre ?? c

  const { salida, fallo } = useMemo((): { salida: Resultado | null; fallo: string | null } => {
    const incompleta = /[+\-−*×/÷(]\s*$/.test(texto.trim())
    try {
      return {
        salida: calcular(texto, alias, estado.enBolivares, nombre, simbolo),
        fallo: null,
      }
    } catch (e) {
      if (e instanceof ErrorDeCuenta) {
        if (incompleta) return { salida: null, fallo: null }
        return { salida: null, fallo: e.message }
      }
      return { salida: null, fallo: 'No se pudo evaluar la cuenta.' }
    }
  }, [texto, alias, estado.enBolivares])

  const esDinero = salida?.valor.dim === 1
  const destinos = useMemo(
    () => MONEDAS_BASE.filter((m) => estado.enBolivares.has(m.codigo)),
    [estado.enBolivares],
  )
  const tasaDestino = estado.enBolivares.get(destino) ?? 1

  const resultadoPrincipal = useMemo(() => {
    if (!salida) return ''
    if (esDinero) {
      return formatearMonto(salida.valor.bs / tasaDestino, destino)
    }
    return formatearNumeroVE(salida.valor.bs, 0, 4)
  }, [salida, esDinero, tasaDestino, destino])

  const copiar = async (valorTexto: string, key: string) => {
    await Clipboard.setStringAsync(valorTexto)
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    setCopiadoKey(key)
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopiadoKey(null), 1600)
  }

  const tocarHaptic = () => {
    Haptics.selectionAsync().catch(() => undefined)
  }

  const insertarNumero = (val: string) => {
    tocarHaptic()
    setTexto((prev) => `${prev}${val}`)
  }

  const insertarMoneda = (mon: string) => {
    tocarHaptic()
    setTexto((prev) => {
      if (!prev) return mon
      return /\s$/.test(prev) ? `${prev}${mon}` : `${prev} ${mon}`
    })
  }

  const insertarOperador = (op: string) => {
    tocarHaptic()
    setTexto((prev) => {
      if (!prev) return op === '−' ? '−' : `${op} `
      const trimmed = prev.replace(/\s+$/, '')
      return `${trimmed} ${op} `
    })
  }

  const insertarParentesis = (p: string) => {
    tocarHaptic()
    setTexto((prev) => `${prev}${p}`)
  }

  const limpiarTodo = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
    setTexto('')
    Keyboard.dismiss()
  }

  const borrarUltimo = () => {
    tocarHaptic()
    setTexto((prev) => {
      if (!prev) return ''
      // Borra tokens completos (operadores con espacios o monedas) de un solo toque
      const match = prev.match(/(\s?[+\-−*×/÷]\s+|\s?(?:USDT|Bs|BS|BSS|USD|EUR|\$|€))$/i)
      if (match) {
        return prev.slice(0, -match[0].length)
      }
      return prev.slice(0, -1)
    })
  }

  const alternarTecladoSistema = () => {
    const siguiente = !tecladoSistema
    setTecladoSistema(siguiente)
    if (!siguiente) {
      Keyboard.dismiss()
    } else {
      setTimeout(() => inputRef.current?.focus(), 60)
    }
  }

  const monedasResumen: Array<{ codigo: 'USD' | 'EUR' | 'USDT'; etiqueta: string }> = [
    { codigo: 'USD', etiqueta: 'USD' },
    { codigo: 'EUR', etiqueta: 'EUR' },
    { codigo: 'USDT', etiqueta: 'USDT' },
  ]

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={estado.refrescando}
          onRefresh={() => void estado.actualizar(false)}
          tintColor={colors.amber}
          colors={[colors.amber]}
          progressBackgroundColor={colors.surface}
        />
      }
    >
      {/* Tira superior de tasas activas */}
      <View style={styles.tasasStrip}>
        <Pressable style={styles.tasasRow} onPress={onIrTasas}>
          {monedasResumen.map((item) => {
            const val = estado.valorActivo(item.codigo)
            const manual = estado.esManual(item.codigo)
            return (
              <View key={item.codigo} style={styles.tasaMini}>
                <View style={styles.tasaMiniHeader}>
                  <Text style={styles.tasaMiniLabel}>{item.etiqueta}</Text>
                  {manual ? <View style={styles.manualDot} /> : null}
                </View>
                <Text style={styles.tasaMiniValor} numberOfLines={1}>
                  {val ? formatearNumeroVE(val, 2, 2) : '—'}
                </Text>
              </View>
            )
          })}
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
            void estado.actualizar(false)
          }}
          disabled={estado.refrescando}
          accessibilityLabel="Actualizar tasas"
        >
          {estado.refrescando || estado.cargando ? (
            <ActivityIndicator size="small" color={colors.amber} />
          ) : (
            <Ionicons name="refresh" size={18} color={colors.amber} />
          )}
        </Pressable>
      </View>

      {/* Banner de feriado bancario o fin de semana (SUDEBAN) */}
      {infoDia.esBancario || infoDia.esFinDeSemana ? (
        <Pressable
          style={({ pressed }) => [styles.sudebanBanner, pressed && styles.pressed]}
          onPress={onIrSudeban}
        >
          <Ionicons name="business-outline" size={18} color={colors.amberText} />
          <View style={styles.sudebanBannerText}>
            <Text style={styles.sudebanBannerTitle}>
              {infoDia.esBancario
                ? `Feriado bancario: ${infoDia.infoFeriado?.motivo ?? 'SUDEBAN'}`
                : 'Fin de semana · Banca sin operaciones'}
            </Text>
            <Text style={styles.sudebanBannerSub}>
              Rige tasa BCV valor {infoDia.diaValorNombre} · Ver calendario →
            </Text>
          </View>
        </Pressable>
      ) : null}

      {/* Aviso si se muestran tasas en caché sin conexión */}
      {estado.offline ? (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={16} color={colors.inkMuted} />
          <Text style={styles.offlineText}>
            Sin conexión. Usando las últimas tasas guardadas en el teléfono.
          </Text>
        </View>
      ) : null}

      {/* Tarjeta principal de la calculadora */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardEyebrow}>CALCULADORA MULTIMONEDA</Text>
          <Pressable
            onPress={alternarTecladoSistema}
            hitSlop={8}
            style={[
              styles.kbdToggle,
              tecladoSistema && styles.kbdToggleActive,
            ]}
            accessibilityLabel="Alternar teclado del teléfono"
          >
            <Ionicons
              name="keypad-outline"
              size={14}
              color={tecladoSistema ? colors.amberText : colors.inkMuted}
            />
            <Text
              style={[
                styles.kbdToggleText,
                tecladoSistema && styles.kbdToggleTextActive,
              ]}
            >
              {tecladoSistema ? 'Teclado móvil' : 'Escribir'}
            </Text>
          </Pressable>
        </View>

        {/* Pantalla de expresión */}
        <View style={[styles.inputWrap, fallo ? styles.inputWrapError : null]}>
          <TextInput
            ref={inputRef}
            value={texto}
            onChangeText={setTexto}
            placeholder="(300 $ + 120 €) ÷ 3"
            placeholderTextColor={colors.inkFaint}
            showSoftInputOnFocus={tecladoSistema}
            autoCorrect={false}
            autoCapitalize="none"
            spellCheck={false}
            maxLength={200}
            returnKeyType="done"
            onSubmitEditing={() => Keyboard.dismiss()}
            style={styles.input}
          />
          {texto.length > 0 ? (
            <Pressable
              onPress={limpiarTodo}
              hitSlop={10}
              style={styles.clearIconBtn}
              accessibilityLabel="Borrar cuenta"
            >
              <Ionicons name="close-circle" size={20} color={colors.inkFaint} />
            </Pressable>
          ) : null}
        </View>

        {/* Error de cuenta */}
        {fallo ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={styles.errorText}>{fallo}</Text>
          </View>
        ) : null}

        {/* Resultado principal dentro de la pantalla de cálculo */}
        {salida ? (
          <View style={styles.resultadoBox}>
            <View style={styles.resultadoTopRow}>
              <Text style={styles.resultadoValor} selectable>
                {resultadoPrincipal}
              </Text>
              <Pressable
                style={({ pressed }) => [
                  styles.copyBtn,
                  copiadoKey === 'principal' && styles.copyBtnOk,
                  pressed && styles.pressed,
                ]}
                onPress={() => void copiar(resultadoPrincipal, 'principal')}
              >
                <Ionicons
                  name={copiadoKey === 'principal' ? 'checkmark' : 'copy-outline'}
                  size={15}
                  color={copiadoKey === 'principal' ? colors.success : colors.amberText}
                />
                <Text
                  style={[
                    styles.copyBtnText,
                    copiadoKey === 'principal' && styles.copyBtnTextOk,
                  ]}
                >
                  {copiadoKey === 'principal' ? 'Copiado' : 'Copiar'}
                </Text>
              </Pressable>
            </View>

            <Text style={styles.comoSeLeyo}>
              {salida.comoSeLeyo}
              {!esDinero ? '  · sin moneda' : ''}
            </Text>

            {esDinero ? (
              <View style={styles.destinosWrap}>
                <Text style={styles.destinosLabel}>en</Text>
                <View style={styles.destinosRow}>
                  {destinos.map((m) => {
                    const activo = m.codigo === destino
                    return (
                      <Pressable
                        key={m.codigo}
                        onPress={() => {
                          tocarHaptic()
                          setDestino(m.codigo)
                        }}
                        style={[styles.destinoPill, activo && styles.destinoPillActive]}
                      >
                        <Text style={[styles.destinoText, activo && styles.destinoTextActive]}>
                          {m.codigo === 'VES' ? 'Bs' : m.simbolo}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Leyenda rápida de colores */}
        <View style={styles.leyendaRow}>
          <View style={styles.leyendaItem}>
            <View style={[styles.leyendaDot, { backgroundColor: colors.amber }]} />
            <Text style={styles.leyendaText}>Monedas</Text>
          </View>
          <View style={styles.leyendaItem}>
            <View style={[styles.leyendaDot, { backgroundColor: colors.inkMuted }]} />
            <Text style={styles.leyendaText}>Números</Text>
          </View>
          <View style={styles.leyendaItem}>
            <View style={[styles.leyendaDot, { backgroundColor: colors.sky }]} />
            <Text style={styles.leyendaText}>Operadores</Text>
          </View>
        </View>

        {/* Teclado completo 6 × 4 */}
        <View style={styles.keypad}>
          {/* Fila 1: Monedas */}
          <View style={styles.keypadRow}>
            {MONEDAS_TECLAS.map((m) => (
              <Pressable
                key={m.token}
                onPress={() => insertarMoneda(m.token)}
                style={({ pressed }) => [styles.key, styles.keyMoneda, pressed && styles.keyPressed]}
              >
                <Text style={styles.keyMonedaText}>{m.token}</Text>
                <Text style={styles.keyMonedaSub}>{m.sub}</Text>
              </Pressable>
            ))}
          </View>

          {/* Fila 2: Control y paréntesis */}
          <View style={styles.keypadRow}>
            <Pressable
              onPress={limpiarTodo}
              style={({ pressed }) => [styles.key, styles.keyControlDanger, pressed && styles.keyPressed]}
            >
              <Text style={styles.keyControlDangerText}>C</Text>
            </Pressable>
            <Pressable
              onPress={() => insertarParentesis('(')}
              style={({ pressed }) => [styles.key, styles.keyNeutral, pressed && styles.keyPressed]}
            >
              <Text style={styles.keyNeutralText}>(</Text>
            </Pressable>
            <Pressable
              onPress={() => insertarParentesis(')')}
              style={({ pressed }) => [styles.key, styles.keyNeutral, pressed && styles.keyPressed]}
            >
              <Text style={styles.keyNeutralText}>)</Text>
            </Pressable>
            <Pressable
              onPress={() => insertarOperador('÷')}
              style={({ pressed }) => [styles.key, styles.keyOp, pressed && styles.keyPressed]}
            >
              <Text style={styles.keyOpText}>÷</Text>
            </Pressable>
          </View>

          {/* Fila 3: 7 8 9 × */}
          <View style={styles.keypadRow}>
            {['7', '8', '9'].map((n) => (
              <Pressable
                key={n}
                onPress={() => insertarNumero(n)}
                style={({ pressed }) => [styles.key, styles.keyNum, pressed && styles.keyPressed]}
              >
                <Text style={styles.keyNumText}>{n}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => insertarOperador('×')}
              style={({ pressed }) => [styles.key, styles.keyOp, pressed && styles.keyPressed]}
            >
              <Text style={styles.keyOpText}>×</Text>
            </Pressable>
          </View>

          {/* Fila 4: 4 5 6 − */}
          <View style={styles.keypadRow}>
            {['4', '5', '6'].map((n) => (
              <Pressable
                key={n}
                onPress={() => insertarNumero(n)}
                style={({ pressed }) => [styles.key, styles.keyNum, pressed && styles.keyPressed]}
              >
                <Text style={styles.keyNumText}>{n}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => insertarOperador('−')}
              style={({ pressed }) => [styles.key, styles.keyOp, pressed && styles.keyPressed]}
            >
              <Text style={styles.keyOpText}>−</Text>
            </Pressable>
          </View>

          {/* Fila 5: 1 2 3 + */}
          <View style={styles.keypadRow}>
            {['1', '2', '3'].map((n) => (
              <Pressable
                key={n}
                onPress={() => insertarNumero(n)}
                style={({ pressed }) => [styles.key, styles.keyNum, pressed && styles.keyPressed]}
              >
                <Text style={styles.keyNumText}>{n}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => insertarOperador('+')}
              style={({ pressed }) => [styles.key, styles.keyOp, pressed && styles.keyPressed]}
            >
              <Text style={styles.keyOpText}>+</Text>
            </Pressable>
          </View>

          {/* Fila 6: 0 00 , ⌫ */}
          <View style={styles.keypadRow}>
            {['0', '00', ','].map((n) => (
              <Pressable
                key={n}
                onPress={() => insertarNumero(n)}
                style={({ pressed }) => [styles.key, styles.keyNum, pressed && styles.keyPressed]}
              >
                <Text style={styles.keyNumText}>{n}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={borrarUltimo}
              onLongPress={limpiarTodo}
              style={({ pressed }) => [styles.key, styles.keyControlDanger, pressed && styles.keyPressed]}
              accessibilityLabel="Borrar último"
            >
              <Ionicons name="backspace-outline" size={22} color={colors.danger} />
            </Pressable>
          </View>
        </View>

        {/* Ejemplos compactos cuando el campo está vacío */}
        {!texto ? (
          <View style={styles.ejemplosWrap}>
            <Text style={styles.ejemplosLabel}>Prueba un ejemplo:</Text>
            <View style={styles.ejemplosRow}>
              {EJEMPLOS.map((ej) => (
                <Pressable
                  key={ej}
                  onPress={() => {
                    tocarHaptic()
                    setTexto(ej)
                  }}
                  style={({ pressed }) => [styles.ejemploChip, pressed && styles.pressed]}
                >
                  <Text style={styles.ejemploText}>{ej}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </View>

      {/* Desglose equivalente en todas las monedas */}
      {salida && esDinero ? (
        <View style={styles.card}>
          <Text style={styles.cardEyebrow}>EQUIVALENCIAS (TOCA PARA COPIAR)</Text>
          <View style={styles.equivList}>
            {destinos.map((m) => {
              const tasa = estado.enBolivares.get(m.codigo)
              if (!tasa) return null
              const monto = salida.valor.bs / tasa
              const textoMonto = formatearMonto(monto, m.codigo)
              const esSeleccionada = m.codigo === destino
              const fueCopiado = copiadoKey === `eq-${m.codigo}`
              return (
                <Pressable
                  key={m.codigo}
                  onPress={() => void copiar(textoMonto, `eq-${m.codigo}`)}
                  style={({ pressed }) => [
                    styles.equivRow,
                    esSeleccionada && styles.equivRowSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <View>
                    <Text style={styles.equivNombre}>{m.nombre}</Text>
                    <Text style={styles.equivTasa}>
                      {m.codigo === 'VES'
                        ? 'Moneda base'
                        : `Tasa: Bs ${formatearTasa(tasa)}`}
                    </Text>
                  </View>
                  <View style={styles.equivRight}>
                    <Text style={styles.equivMonto}>{textoMonto}</Text>
                    <Ionicons
                      name={fueCopiado ? 'checkmark-circle' : 'copy-outline'}
                      size={16}
                      color={fueCopiado ? colors.success : colors.inkFaint}
                    />
                  </View>
                </Pressable>
              )
            })}
          </View>
        </View>
      ) : null}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: 14,
    paddingBottom: 24,
    gap: 12,
  },
  pressed: {
    opacity: 0.78,
  },
  tasasStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tasasRow: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  tasaMini: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  tasaMiniHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tasaMiniLabel: {
    color: colors.inkFaint,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  manualDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.sky,
  },
  tasaMiniValor: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  refreshBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sudebanBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.amberSoft,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  sudebanBannerText: {
    flex: 1,
  },
  sudebanBannerTitle: {
    color: colors.amberText,
    fontSize: 13,
    fontWeight: '700',
  },
  sudebanBannerSub: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 2,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  offlineText: {
    color: colors.inkMuted,
    fontSize: 12,
    flex: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardEyebrow: {
    color: colors.inkFaint,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  kbdToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  kbdToggleActive: {
    borderColor: 'rgba(245, 158, 11, 0.5)',
    backgroundColor: colors.amberSoft,
  },
  kbdToggleText: {
    color: colors.inkMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  kbdToggleTextActive: {
    color: colors.amberText,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 56,
  },
  inputWrapError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    color: colors.ink,
    fontSize: 19,
    fontFamily: 'monospace',
    paddingVertical: 10,
  },
  clearIconBtn: {
    paddingLeft: 6,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  resultadoBox: {
    backgroundColor: colors.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 10,
    padding: 12,
  },
  resultadoTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  resultadoValor: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    flex: 1,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    backgroundColor: colors.amberSoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  copyBtnOk: {
    borderColor: 'rgba(34, 197, 94, 0.45)',
    backgroundColor: colors.successSoft,
  },
  copyBtnText: {
    color: colors.amberText,
    fontSize: 12,
    fontWeight: '700',
  },
  copyBtnTextOk: {
    color: colors.success,
  },
  comoSeLeyo: {
    color: colors.inkFaint,
    fontSize: 12,
    fontFamily: 'monospace',
    marginTop: 5,
  },
  destinosWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  destinosLabel: {
    color: colors.inkFaint,
    fontSize: 12,
  },
  destinosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  destinoPill: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: colors.surface,
  },
  destinoPillActive: {
    borderColor: colors.amber,
    backgroundColor: colors.amberSoft,
  },
  destinoText: {
    color: colors.inkMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  destinoTextActive: {
    color: colors.amberText,
  },
  leyendaRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 12,
    marginBottom: 8,
  },
  leyendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  leyendaDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  leyendaText: {
    color: colors.inkFaint,
    fontSize: 11,
    fontWeight: '600',
  },
  keypad: {
    gap: 8,
  },
  keypadRow: {
    flexDirection: 'row',
    gap: 8,
  },
  key: {
    flex: 1,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.97 }],
  },
  keyMoneda: {
    backgroundColor: colors.amberSoft,
    borderColor: 'rgba(245, 158, 11, 0.5)',
    height: 54,
  },
  keyMonedaText: {
    color: colors.amberText,
    fontSize: 15,
    fontWeight: '800',
  },
  keyMonedaSub: {
    color: 'rgba(251, 191, 36, 0.65)',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 1,
  },
  keyNum: {
    backgroundColor: colors.surfaceSubtle,
    borderColor: colors.border,
  },
  keyNumText: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  keyOp: {
    backgroundColor: colors.skySoft,
    borderColor: 'rgba(56, 189, 248, 0.45)',
  },
  keyOpText: {
    color: colors.sky,
    fontSize: 22,
    fontWeight: '700',
  },
  keyNeutral: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
  },
  keyNeutralText: {
    color: colors.inkMuted,
    fontSize: 18,
    fontWeight: '700',
  },
  keyControlDanger: {
    backgroundColor: colors.dangerSoft,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  keyControlDangerText: {
    color: colors.danger,
    fontSize: 17,
    fontWeight: '800',
  },
  ejemplosWrap: {
    marginTop: 14,
  },
  ejemplosLabel: {
    color: colors.inkFaint,
    fontSize: 11,
    marginBottom: 7,
  },
  ejemplosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  ejemploChip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  ejemploText: {
    color: colors.inkMuted,
    fontSize: 11,
    fontFamily: 'monospace',
  },
  equivList: {
    marginTop: 10,
    gap: 8,
  },
  equivRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  equivRowSelected: {
    borderColor: 'rgba(245, 158, 11, 0.45)',
    backgroundColor: colors.amberSoft,
  },
  equivNombre: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  equivTasa: {
    color: colors.inkFaint,
    fontSize: 11,
    marginTop: 2,
  },
  equivRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  equivMonto: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
})
