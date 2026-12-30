import { useMemo, useRef, useState } from 'react'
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

const EJEMPLOS = ['(300 $ + 120 €) / 3', '850 usdt * 1,16', '1200 $ - 340,50 €']

const ATAJOS = ['$', '€', 'USDT', 'Bs', '+', '-', '*', '/', '(', ')']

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
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const alias = useMemo(() => crearAliasMonedas(), [])
  const infoDia = useMemo(() => resolverDiaValorBcv(new Date()), [])

  const simbolo = (c: string) => MONEDAS_BASE.find((m) => m.codigo === c)?.simbolo ?? c
  const nombre = (c: string) => MONEDAS_BASE.find((m) => m.codigo === c)?.nombre ?? c

  const { salida, fallo } = useMemo((): { salida: Resultado | null; fallo: string | null } => {
    try {
      return {
        salida: calcular(texto, alias, estado.enBolivares, nombre, simbolo),
        fallo: null,
      }
    } catch (e) {
      if (e instanceof ErrorDeCuenta) {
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

  const insertar = (token: string) => {
    Haptics.selectionAsync().catch(() => undefined)
    setTexto((prev) => {
      if (!prev) return token
      const necesitaEspacio =
        ['+', '-', '*', '/'].includes(token) && !prev.endsWith(' ')
      const esMoneda = ['$', '€', 'USDT', 'Bs'].includes(token)
      if (necesitaEspacio) return `${prev} ${token} `
      if (esMoneda && !prev.endsWith(' ')) return `${prev} ${token}`
      return `${prev}${token}`
    })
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
          {texto.length > 0 ? (
            <Pressable
              onPress={() => {
                setTexto('')
                Keyboard.dismiss()
              }}
              hitSlop={8}
            >
              <Text style={styles.limpiarText}>Limpiar</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.inputWrap, fallo ? styles.inputWrapError : null]}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            placeholder="(300 $ + 120 €) / 3"
            placeholderTextColor={colors.inkFaint}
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
              onPress={() => setTexto('')}
              hitSlop={10}
              style={styles.clearIconBtn}
              accessibilityLabel="Borrar cuenta"
            >
              <Ionicons name="close-circle" size={20} color={colors.inkFaint} />
            </Pressable>
          ) : null}
        </View>

        {/* Botones rápidos para escribir cómodo en el celular */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.atajosRow}
          keyboardShouldPersistTaps="always"
        >
          {ATAJOS.map((tok) => {
            const esMoneda = ['$', '€', 'USDT', 'Bs'].includes(tok)
            return (
              <Pressable
                key={tok}
                onPress={() => insertar(tok)}
                style={({ pressed }) => [
                  styles.atajoChip,
                  esMoneda && styles.atajoChipMoneda,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.atajoText, esMoneda && styles.atajoTextMoneda]}>
                  {tok}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>

        {/* Ejemplos cuando el campo está vacío */}
        {!texto ? (
          <View style={styles.ejemplosWrap}>
            <Text style={styles.ejemplosLabel}>Prueba un ejemplo:</Text>
            <View style={styles.ejemplosRow}>
              {EJEMPLOS.map((ej) => (
                <Pressable
                  key={ej}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => undefined)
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

        {/* Selector de moneda destino */}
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
                      Haptics.selectionAsync().catch(() => undefined)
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

        {/* Error de cuenta */}
        {fallo ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
            <Text style={styles.errorText}>{fallo}</Text>
          </View>
        ) : null}

        {/* Resultado principal */}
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
    padding: 16,
    paddingBottom: 28,
    gap: 14,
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
    padding: 16,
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
  limpiarText: {
    color: colors.amberText,
    fontSize: 12,
    fontWeight: '600',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 54,
  },
  inputWrapError: {
    borderColor: colors.danger,
  },
  input: {
    flex: 1,
    color: colors.ink,
    fontSize: 18,
    fontFamily: 'monospace',
    paddingVertical: 10,
  },
  clearIconBtn: {
    paddingLeft: 6,
  },
  atajosRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 12,
    paddingBottom: 2,
  },
  atajoChip: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 8,
    minWidth: 40,
    alignItems: 'center',
  },
  atajoChipMoneda: {
    borderColor: 'rgba(245, 158, 11, 0.45)',
    backgroundColor: colors.amberSoft,
  },
  atajoText: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  atajoTextMoneda: {
    color: colors.amberText,
  },
  ejemplosWrap: {
    marginTop: 14,
  },
  ejemplosLabel: {
    color: colors.inkFaint,
    fontSize: 11,
    marginBottom: 8,
  },
  ejemplosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ejemploChip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  ejemploText: {
    color: colors.inkMuted,
    fontSize: 12,
    fontFamily: 'monospace',
  },
  destinosWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },
  destinosLabel: {
    color: colors.inkFaint,
    fontSize: 13,
  },
  destinosRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  destinoPill: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: colors.bg,
  },
  destinoPillActive: {
    borderColor: colors.amber,
    backgroundColor: colors.amberSoft,
  },
  destinoText: {
    color: colors.inkMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  destinoTextActive: {
    color: colors.amberText,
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
    marginTop: 14,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
  resultadoBox: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 16,
    paddingTop: 14,
  },
  resultadoTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  resultadoValor: {
    color: colors.ink,
    fontSize: 28,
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
    paddingVertical: 7,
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
    marginTop: 6,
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
