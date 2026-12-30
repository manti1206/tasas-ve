import { useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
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
import { resolverDiaValorBcv } from '../lib/calendarioBancario'
import {
  formatearFechaVE,
  formatearHoraCaracas,
  formatearNumeroVE,
  formatearTasa,
} from '../lib/formato'
import { formatearTamanoMB } from '../lib/actualizacion'
import type { CodigoMonedaTasa } from '../lib/tasasService'
import type { UseActualizacionResult } from '../hooks/useActualizacion'
import type { UseTasasResult } from '../hooks/useTasas'

interface TasasScreenProps {
  estado: UseTasasResult
  actualizacion: UseActualizacionResult
  onIrSudeban: () => void
}

const META: Record<
  CodigoMonedaTasa,
  { titulo: string; subtitulo: string; fuente: string; emoji: string }
> = {
  USD: {
    titulo: 'Dólar BCV',
    subtitulo: 'Tasa oficial de referencia',
    fuente: 'BCV · DolarAPI',
    emoji: '💵',
  },
  EUR: {
    titulo: 'Euro BCV',
    subtitulo: 'Tasa oficial de referencia',
    fuente: 'BCV · DolarAPI',
    emoji: '💶',
  },
  USDT: {
    titulo: 'Tether USDT',
    subtitulo: 'Mediana del libro P2P',
    fuente: 'Binance P2P',
    emoji: '₮',
  },
}

export function TasasScreen({ estado, actualizacion, onIrSudeban }: TasasScreenProps) {
  const [editando, setEditando] = useState<CodigoMonedaTasa | null>(null)
  const [inputManual, setInputManual] = useState('')
  const [errorManual, setErrorManual] = useState<string | null>(null)
  const [copiado, setCopiado] = useState<CodigoMonedaTasa | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const infoDia = useMemo(() => resolverDiaValorBcv(new Date()), [])
  const tamanoApk = formatearTamanoMB(actualizacion.info?.tamanoBytes)

  const usdVal = estado.valorActivo('USD')
  const eurVal = estado.valorActivo('EUR')
  const usdtVal = estado.valorActivo('USDT')

  const eurEnUsd = usdVal && eurVal ? eurVal / usdVal : null
  const usdtEnUsd = usdVal && usdtVal ? usdtVal / usdVal : null
  const brechaPct = usdVal && usdtVal ? ((usdtVal - usdVal) / usdVal) * 100 : null

  const copiarTasa = async (codigo: CodigoMonedaTasa, valor: number) => {
    await Clipboard.setStringAsync(formatearTasa(valor))
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    setCopiado(codigo)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setCopiado(null), 1500)
  }

  const abrirEditor = (codigo: CodigoMonedaTasa) => {
    const actual = estado.valorActivo(codigo)
    setInputManual(actual ? String(actual).replace('.', ',') : '')
    setErrorManual(null)
    setEditando(codigo)
  }

  const guardarEditor = async () => {
    if (!editando) return
    const limpio = inputManual.trim().replace(/\s+/g, '')
    const corte = Math.max(limpio.lastIndexOf(','), limpio.lastIndexOf('.'))
    const normalizado =
      corte === -1
        ? limpio
        : limpio.slice(0, corte).replace(/[.,]/g, '') + '.' + limpio.slice(corte + 1)
    const num = Number(normalizado)
    if (!Number.isFinite(num) || num <= 0) {
      setErrorManual('Escribe un número válido mayor que cero.')
      return
    }
    await estado.fijarManual(editando, num)
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    setEditando(null)
  }

  const orden: CodigoMonedaTasa[] = ['USD', 'EUR', 'USDT']

  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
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
        {/* Cabecera de actualización */}
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.topTitle}>Tasas en vivo</Text>
            <Text style={styles.topSub}>
              {estado.actualizadoEn
                ? `Actualizado: ${formatearFechaVE(estado.actualizadoEn)} · ${formatearHoraCaracas(estado.actualizadoEn)}`
                : estado.cargando
                  ? 'Consultando fuentes…'
                  : 'Sin datos guardados todavía'}
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [styles.updateBtn, pressed && styles.pressed]}
            onPress={() => void estado.actualizar(false)}
            disabled={estado.refrescando}
          >
            {estado.refrescando ? (
              <ActivityIndicator size="small" color={colors.bg} />
            ) : (
              <>
                <Ionicons name="refresh" size={16} color={colors.bg} />
                <Text style={styles.updateBtnText}>Actualizar</Text>
              </>
            )}
          </Pressable>
        </View>

        {/* Estado bancario del día (SUDEBAN) */}
        <Pressable
          onPress={onIrSudeban}
          style={({ pressed }) => [
            styles.estadoDiaCard,
            (infoDia.esBancario || infoDia.esFinDeSemana) && styles.estadoDiaCardAlerta,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name={
              infoDia.esBancario || infoDia.esFinDeSemana
                ? 'business-outline'
                : 'checkmark-circle-outline'
            }
            size={20}
            color={
              infoDia.esBancario || infoDia.esFinDeSemana ? colors.amberText : colors.success
            }
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.estadoDiaTitulo}>{infoDia.etiquetaValor}</Text>
            <Text style={styles.estadoDiaSub}>{infoDia.textoExplicativo}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} />
        </Pressable>

        {/* Tarjetas por moneda */}
        {orden.map((codigo) => {
          const meta = META[codigo]
          const item = estado.tasas[codigo]
          const manual = estado.esManual(codigo)
          const activo = estado.valorActivo(codigo)
          const error = estado.errores[codigo]

          return (
            <View key={codigo} style={styles.rateCard}>
              <View style={styles.rateCardTop}>
                <View style={styles.rateTitleWrap}>
                  <View style={styles.emojiBox}>
                    <Text style={styles.emojiText}>{meta.emoji}</Text>
                  </View>
                  <View>
                    <Text style={styles.rateTitle}>
                      {meta.titulo} <Text style={styles.rateCode}>{codigo}</Text>
                    </Text>
                    <Text style={styles.rateSub}>{meta.subtitulo}</Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.badge,
                    manual
                      ? styles.badgeSky
                      : item?.vigente
                        ? styles.badgeSuccess
                        : styles.badgeAmber,
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      manual
                        ? styles.badgeTextSky
                        : item?.vigente
                          ? styles.badgeTextSuccess
                          : styles.badgeTextAmber,
                    ]}
                  >
                    {manual
                      ? 'Manual'
                      : item
                        ? codigo === 'USDT'
                          ? 'En vivo'
                          : item.esBancario
                            ? `Rige ${item.diaValorNombre ?? 'próx. hábil'}`
                            : item.vigente
                              ? 'Hoy'
                              : 'Anterior'
                        : '—'}
                  </Text>
                </View>
              </View>

              <View style={styles.rateValueRow}>
                <Pressable
                  onPress={() => (activo ? void copiarTasa(codigo, activo) : undefined)}
                  style={{ flex: 1 }}
                >
                  <Text style={styles.rateValue}>
                    {activo ? `Bs ${formatearTasa(activo)}` : '—'}
                  </Text>
                  <Text style={styles.rateFuente}>
                    {manual
                      ? `Valor personalizado · en vivo: ${item ? `Bs ${formatearTasa(item.valor)}` : '—'}`
                      : item
                        ? `${meta.fuente} · ${formatearFechaVE(item.fecha)}`
                        : error
                          ? `Error: ${error}`
                          : meta.fuente}
                  </Text>
                </Pressable>

                {activo ? (
                  <Pressable
                    onPress={() => void copiarTasa(codigo, activo)}
                    style={({ pressed }) => [styles.iconAction, pressed && styles.pressed]}
                    accessibilityLabel={`Copiar tasa ${codigo}`}
                  >
                    <Ionicons
                      name={copiado === codigo ? 'checkmark' : 'copy-outline'}
                      size={18}
                      color={copiado === codigo ? colors.success : colors.inkMuted}
                    />
                  </Pressable>
                ) : null}
              </View>

              {/* Desglose compra / venta para USDT */}
              {codigo === 'USDT' && !manual && item && (item.compra || item.venta) ? (
                <View style={styles.p2pRow}>
                  <View style={styles.p2pCell}>
                    <Text style={styles.p2pLabel}>Mediana Compra</Text>
                    <Text style={styles.p2pValue}>
                      {item.compra ? `Bs ${formatearTasa(item.compra)}` : '—'}
                    </Text>
                  </View>
                  <View style={styles.p2pDivider} />
                  <View style={styles.p2pCell}>
                    <Text style={styles.p2pLabel}>Mediana Venta</Text>
                    <Text style={styles.p2pValue}>
                      {item.venta ? `Bs ${formatearTasa(item.venta)}` : '—'}
                    </Text>
                  </View>
                </View>
              ) : null}

              {/* Controles de tasa manual */}
              <View style={styles.rateFooter}>
                <Pressable
                  onPress={() => abrirEditor(codigo)}
                  style={({ pressed }) => [styles.footerLink, pressed && styles.pressed]}
                >
                  <Ionicons name="create-outline" size={14} color={colors.amberText} />
                  <Text style={styles.footerLinkText}>
                    {manual ? 'Editar tasa manual' : 'Usar tasa manual'}
                  </Text>
                </Pressable>

                {manual ? (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => undefined)
                      void estado.restaurarAutomatica(codigo)
                    }}
                    style={({ pressed }) => [styles.footerLink, pressed && styles.pressed]}
                  >
                    <Ionicons name="refresh-outline" size={14} color={colors.sky} />
                    <Text style={[styles.footerLinkText, { color: colors.sky }]}>
                      Volver a en vivo
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          )
        })}

        {/* Referencias cruzadas y brecha */}
        {usdVal && (eurEnUsd || usdtEnUsd) ? (
          <View style={styles.crossCard}>
            <Text style={styles.crossEyebrow}>REFERENCIAS CRUZADAS</Text>
            <View style={styles.crossGrid}>
              {eurEnUsd ? (
                <View style={styles.crossCell}>
                  <Text style={styles.crossLabel}>1 EUR</Text>
                  <Text style={styles.crossVal}>{formatearNumeroVE(eurEnUsd, 4, 4)} USD</Text>
                </View>
              ) : null}
              {usdtEnUsd ? (
                <View style={styles.crossCell}>
                  <Text style={styles.crossLabel}>1 USDT</Text>
                  <Text style={styles.crossVal}>{formatearNumeroVE(usdtEnUsd, 4, 4)} USD</Text>
                </View>
              ) : null}
              {brechaPct !== null ? (
                <View style={styles.crossCell}>
                  <Text style={styles.crossLabel}>Brecha USDT vs BCV</Text>
                  <Text
                    style={[
                      styles.crossVal,
                      { color: brechaPct >= 0 ? colors.amberText : colors.success },
                    ]}
                  >
                    {brechaPct >= 0 ? '+' : ''}
                    {formatearNumeroVE(brechaPct, 2, 2)}%
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Información y actualización de la aplicación */}
        <View style={styles.appCard}>
          <View style={styles.appCardTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.crossEyebrow}>APLICACIÓN</Text>
              <Text style={styles.appTitle}>Tasas VE v{actualizacion.versionActual}</Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.checkBtn, pressed && styles.pressed]}
              onPress={() => void actualizacion.verificarAhora()}
              disabled={actualizacion.buscando}
            >
              {actualizacion.buscando ? (
                <ActivityIndicator size="small" color={colors.ink} />
              ) : (
                <>
                  <Ionicons name="sync-outline" size={14} color={colors.ink} />
                  <Text style={styles.checkBtnText}>Buscar actualización</Text>
                </>
              )}
            </Pressable>
          </View>

          {actualizacion.info?.disponible ? (
            <Pressable
              style={({ pressed }) => [styles.downloadBtn, pressed && styles.pressed]}
              onPress={() => void actualizacion.descargar()}
            >
              <Ionicons name="cloud-download-outline" size={16} color={colors.bg} />
              <Text style={styles.downloadBtnText}>
                Descargar v{actualizacion.info.versionRemota}
                {tamanoApk ? ` (${tamanoApk})` : ''}
              </Text>
            </Pressable>
          ) : actualizacion.mensaje ? (
            <Text style={styles.appMsg}>{actualizacion.mensaje}</Text>
          ) : null}
        </View>
      </ScrollView>

      {/* Modal para tasa manual */}
      <Modal
        visible={editando !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditando(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Tasa manual · {editando ?? ''}
            </Text>
            <Text style={styles.modalSub}>
              Se guardará en este teléfono y la calculadora la usará hasta que vuelvas a la tasa en
              vivo.
            </Text>
            <TextInput
              value={inputManual}
              onChangeText={(t) => {
                setInputManual(t)
                setErrorManual(null)
              }}
              keyboardType="decimal-pad"
              placeholder="Ej: 52,4800"
              placeholderTextColor={colors.inkFaint}
              autoFocus
              style={styles.modalInput}
            />
            {errorManual ? <Text style={styles.modalError}>{errorManual}</Text> : null}
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setEditando(null)}
              >
                <Text style={styles.modalBtnCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, styles.modalBtnSave]}
                onPress={() => void guardarEditor()}
              >
                <Text style={styles.modalBtnSaveText}>Guardar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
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
    gap: 12,
  },
  pressed: {
    opacity: 0.78,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 4,
  },
  topTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '800',
  },
  topSub: {
    color: colors.inkFaint,
    fontSize: 12,
    marginTop: 2,
  },
  updateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.amber,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    minWidth: 112,
    justifyContent: 'center',
  },
  updateBtnText: {
    color: colors.bg,
    fontSize: 13,
    fontWeight: '800',
  },
  estadoDiaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 13,
  },
  estadoDiaCardAlerta: {
    backgroundColor: colors.amberSoft,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  estadoDiaTitulo: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  estadoDiaSub: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  rateCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  rateCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  rateTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  emojiBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.surfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: {
    fontSize: 18,
    color: colors.amberText,
    fontWeight: '700',
  },
  rateTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  rateCode: {
    color: colors.inkFaint,
    fontSize: 12,
    fontWeight: '600',
  },
  rateSub: {
    color: colors.inkFaint,
    fontSize: 11,
    marginTop: 1,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  badgeSuccess: {
    backgroundColor: colors.successSoft,
    borderColor: 'rgba(34, 197, 94, 0.35)',
  },
  badgeAmber: {
    backgroundColor: colors.amberSoft,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  badgeSky: {
    backgroundColor: colors.skySoft,
    borderColor: 'rgba(56, 189, 248, 0.4)',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  badgeTextSuccess: {
    color: colors.success,
  },
  badgeTextAmber: {
    color: colors.amberText,
  },
  badgeTextSky: {
    color: colors.sky,
  },
  rateValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rateValue: {
    color: colors.ink,
    fontSize: 27,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rateFuente: {
    color: colors.inkFaint,
    fontSize: 11,
    marginTop: 3,
  },
  iconAction: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  p2pRow: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 9,
  },
  p2pCell: {
    flex: 1,
    alignItems: 'center',
  },
  p2pDivider: {
    width: 1,
    backgroundColor: colors.border,
  },
  p2pLabel: {
    color: colors.inkFaint,
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  p2pValue: {
    color: colors.inkMuted,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  rateFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  footerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  footerLinkText: {
    color: colors.amberText,
    fontSize: 12,
    fontWeight: '600',
  },
  crossCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    marginTop: 2,
  },
  crossEyebrow: {
    color: colors.inkFaint,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  crossGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  crossCell: {
    flex: 1,
    minWidth: 110,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 11,
  },
  crossLabel: {
    color: colors.inkFaint,
    fontSize: 11,
  },
  crossVal: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
  },
  modalTitle: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '800',
  },
  modalSub: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  modalInput: {
    marginTop: 14,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontVariant: ['tabular-nums'],
  },
  modalError: {
    color: colors.danger,
    fontSize: 12,
    marginTop: 6,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalBtnCancel: {
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalBtnCancelText: {
    color: colors.inkMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  modalBtnSave: {
    backgroundColor: colors.amber,
  },
  modalBtnSaveText: {
    color: colors.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  appCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  appCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  appTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
    marginTop: -4,
  },
  checkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    minWidth: 138,
    justifyContent: 'center',
  },
  checkBtnText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.amber,
    borderRadius: 10,
    paddingVertical: 11,
  },
  downloadBtnText: {
    color: colors.bg,
    fontSize: 13,
    fontWeight: '800',
  },
  appMsg: {
    color: colors.inkMuted,
    fontSize: 12,
  },
})
