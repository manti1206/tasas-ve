import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '../theme'
import {
  esFeriadoBancario,
  esFinDeSemana,
  listarFeriadosSudeban,
  ymdCaracas,
  type FeriadoBancario,
} from '../lib/calendarioBancario'
import { formatearFechaVE } from '../lib/formato'

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

const MESES_CORTOS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
]

const DIAS_HEADERS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

export function CalendarioSudebanScreen() {
  const hoyStr = useMemo(() => ymdCaracas(new Date()), [])
  const anioInicial = Number(hoyStr.slice(0, 4)) || 2026
  const mesInicial = (Number(hoyStr.slice(5, 7)) || 1) - 1

  const [anio, setAnio] = useState<number>(
    [2025, 2026, 2027].includes(anioInicial) ? anioInicial : 2026,
  )
  const [vista, setVista] = useState<'lista' | 'calendario'>('lista')
  const [mes, setMes] = useState<number>(mesInicial)
  const [filtroTipo, setFiltroTipo] = useState<'todos' | 'bancario' | 'nacional'>('todos')
  const [busqueda, setBusqueda] = useState('')
  const [diaSeleccionado, setDiaSeleccionado] = useState<string | null>(null)

  const feriadosAnio = useMemo(() => listarFeriadosSudeban(anio), [anio])

  const totalBancarios = useMemo(
    () => feriadosAnio.filter((x) => x.tipo === 'bancario').length,
    [feriadosAnio],
  )
  const totalNacionales = useMemo(
    () => feriadosAnio.filter((x) => x.tipo === 'nacional').length,
    [feriadosAnio],
  )

  const feriadosLista = useMemo(() => {
    const q = busqueda.toLowerCase().trim()
    return feriadosAnio.filter((f) => {
      if (filtroTipo === 'bancario' && f.tipo !== 'bancario') return false
      if (filtroTipo === 'nacional' && f.tipo !== 'nacional') return false
      if (q) {
        const coincideMotivo = f.motivo.toLowerCase().includes(q)
        const coincideFecha = f.fecha.includes(q) || formatearFechaVE(f.fecha).includes(q)
        const coincideDia = (f.diaNombre ?? '').toLowerCase().includes(q)
        if (!coincideMotivo && !coincideFecha && !coincideDia) return false
      }
      return true
    })
  }, [feriadosAnio, filtroTipo, busqueda])

  const mapaFeriados = useMemo(() => {
    const m = new Map<string, FeriadoBancario>()
    feriadosAnio.forEach((f) => m.set(f.fecha, f))
    return m
  }, [feriadosAnio])

  const conteoPorMes = useMemo(() => {
    const counts = new Array<number>(12).fill(0)
    feriadosAnio.forEach((f) => {
      const m = parseInt(f.fecha.slice(5, 7), 10) - 1
      if (m >= 0 && m < 12) counts[m]++
    })
    return counts
  }, [feriadosAnio])

  const feriadosMes = useMemo(() => {
    const prefix = `${anio}-${pad2(mes + 1)}`
    return feriadosAnio.filter((f) => f.fecha.startsWith(prefix))
  }, [feriadosAnio, anio, mes])

  const diasMes = useMemo(() => {
    const primerDia = new Date(Date.UTC(anio, mes, 1, 12, 0, 0))
    const ultimoDia = new Date(Date.UTC(anio, mes + 1, 0, 12, 0, 0))
    const totalDias = ultimoDia.getUTCDate()

    let primerDiaSemana = primerDia.getUTCDay() - 1
    if (primerDiaSemana === -1) primerDiaSemana = 6

    const celdas: Array<{
      dia: number | null
      iso: string
      feriado: FeriadoBancario | null
      esFinde: boolean
      esHoy: boolean
    }> = []

    for (let i = 0; i < primerDiaSemana; i++) {
      celdas.push({ dia: null, iso: '', feriado: null, esFinde: false, esHoy: false })
    }

    for (let d = 1; d <= totalDias; d++) {
      const iso = `${anio}-${pad2(mes + 1)}-${pad2(d)}`
      celdas.push({
        dia: d,
        iso,
        feriado: mapaFeriados.get(iso) ?? null,
        esFinde: esFinDeSemana(iso),
        esHoy: iso === hoyStr,
      })
    }

    return celdas
  }, [anio, mes, mapaFeriados, hoyStr])

  const feriadoHoy = useMemo(() => {
    const todosHoy = listarFeriadosSudeban(Number(hoyStr.slice(0, 4)))
    if (!esFeriadoBancario(hoyStr)) return null
    return todosHoy.find((f) => f.fecha === hoyStr) ?? null
  }, [hoyStr])

  const feriadoDetalle = diaSeleccionado ? mapaFeriados.get(diaSeleccionado) ?? null : null

  const cambiarMes = (delta: number) => {
    setDiaSeleccionado(null)
    const nuevo = mes + delta
    if (nuevo < 0) {
      if (anio > 2025) {
        setAnio(anio - 1)
        setMes(11)
      }
      return
    }
    if (nuevo > 11) {
      if (anio < 2027) {
        setAnio(anio + 1)
        setMes(0)
      }
      return
    }
    setMes(nuevo)
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Banner si hoy es feriado bancario o nacional */}
      {feriadoHoy ? (
        <View style={styles.hoyBanner}>
          <View style={styles.hoyIconBox}>
            <Ionicons name="business-outline" size={24} color={colors.amberText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.hoyEyebrow}>
              {feriadoHoy.tipo === 'bancario'
                ? '¡HOY ES FERIADO BANCARIO!'
                : '¡HOY ES FERIADO NACIONAL!'}
            </Text>
            <Text style={styles.hoyTitulo}>{feriadoHoy.motivo}</Text>
            <Text style={styles.hoyDesc}>
              Los bancos no operan hoy. La tasa oficial BCV rige con fecha valor{' '}
              <Text style={{ color: colors.amberText, fontWeight: '700' }}>
                {feriadoHoy.diaEfectivoNombre} ({formatearFechaVE(feriadoHoy.fechaEfectivaBcv ?? '')})
              </Text>
              .
            </Text>
            {feriadoHoy.trasladadoDesde ? (
              <Text style={styles.hoyTraslado}>
                Trasladado del {formatearFechaVE(feriadoHoy.trasladadoDesde)}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Selector de año y vista */}
      <View style={styles.controlsCard}>
        <View style={styles.segmented}>
          {[2025, 2026, 2027].map((y) => {
            const activo = anio === y
            return (
              <Pressable
                key={y}
                onPress={() => {
                  setAnio(y)
                  setDiaSeleccionado(null)
                }}
                style={[styles.segBtn, activo && styles.segBtnActive]}
              >
                <Text style={[styles.segText, activo && styles.segTextActive]}>{y}</Text>
              </Pressable>
            )
          })}
        </View>

        <View style={styles.segmented}>
          <Pressable
            onPress={() => setVista('lista')}
            style={[styles.segBtn, vista === 'lista' && styles.segBtnActive]}
          >
            <Ionicons
              name="list-outline"
              size={14}
              color={vista === 'lista' ? colors.bg : colors.inkMuted}
            />
            <Text style={[styles.segText, vista === 'lista' && styles.segTextActive]}>
              Lista ({feriadosAnio.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setVista('calendario')}
            style={[styles.segBtn, vista === 'calendario' && styles.segBtnActive]}
          >
            <Ionicons
              name="calendar-outline"
              size={14}
              color={vista === 'calendario' ? colors.bg : colors.inkMuted}
            />
            <Text style={[styles.segText, vista === 'calendario' && styles.segTextActive]}>
              Mes
            </Text>
          </Pressable>
        </View>
      </View>

      {vista === 'lista' ? (
        <View style={styles.listSection}>
          {/* Filtros */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtrosRow}
          >
            {(
              [
                { id: 'todos', label: `Todos (${feriadosAnio.length})` },
                { id: 'bancario', label: `Bancarios (${totalBancarios})` },
                { id: 'nacional', label: `Nacionales (${totalNacionales})` },
              ] as const
            ).map((f) => {
              const activo = filtroTipo === f.id
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setFiltroTipo(f.id)}
                  style={[styles.filtroPill, activo && styles.filtroPillActive]}
                >
                  <Text style={[styles.filtroText, activo && styles.filtroTextActive]}>
                    {f.label}
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>

          {/* Buscador */}
          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={16} color={colors.inkFaint} />
            <TextInput
              value={busqueda}
              onChangeText={setBusqueda}
              placeholder="Buscar feriado o fecha..."
              placeholderTextColor={colors.inkFaint}
              style={styles.searchInput}
            />
            {busqueda.length > 0 ? (
              <Pressable onPress={() => setBusqueda('')} hitSlop={8}>
                <Ionicons name="close-circle" size={17} color={colors.inkFaint} />
              </Pressable>
            ) : null}
          </View>

          {/* Tarjetas de feriados */}
          {feriadosLista.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No se encontraron feriados con ese filtro.
              </Text>
            </View>
          ) : (
            feriadosLista.map((f) => {
              const esHoy = f.fecha === hoyStr
              const esPasado = f.fecha < hoyStr
              const esBancario = f.tipo === 'bancario'

              return (
                <View
                  key={f.fecha}
                  style={[
                    styles.feriadoCard,
                    esHoy && styles.feriadoCardHoy,
                    esPasado && !esHoy && styles.feriadoCardPasado,
                  ]}
                >
                  <View style={styles.feriadoTop}>
                    <View style={styles.feriadoFechaWrap}>
                      <Text style={styles.feriadoFecha}>{formatearFechaVE(f.fecha)}</Text>
                      <Text style={styles.feriadoDia}>{f.diaNombre}</Text>
                    </View>
                    <View style={styles.feriadoBadges}>
                      <View
                        style={[
                          styles.tipoBadge,
                          esBancario ? styles.tipoBadgeBancario : styles.tipoBadgeNacional,
                        ]}
                      >
                        <Text
                          style={[
                            styles.tipoText,
                            esBancario ? styles.tipoTextBancario : styles.tipoTextNacional,
                          ]}
                        >
                          {esBancario ? 'Bancario' : 'Nacional'}
                        </Text>
                      </View>
                      {esHoy ? (
                        <View style={styles.hoyPill}>
                          <Text style={styles.hoyPillText}>¡HOY!</Text>
                        </View>
                      ) : !esPasado ? (
                        <View style={styles.proxPill}>
                          <Text style={styles.proxPillText}>Próximo</Text>
                        </View>
                      ) : (
                        <Text style={styles.pasadoText}>Pasado</Text>
                      )}
                    </View>
                  </View>

                  <Text style={styles.feriadoMotivo}>{f.motivo}</Text>
                  {f.trasladadoDesde ? (
                    <Text style={styles.feriadoMeta}>
                      Trasladado del {formatearFechaVE(f.trasladadoDesde)}
                    </Text>
                  ) : null}
                  <Text style={styles.feriadoValor}>
                    Fecha valor BCV: {f.diaEfectivoNombre}{' '}
                    {formatearFechaVE(f.fechaEfectivaBcv ?? '')}
                  </Text>
                </View>
              )
            })
          )}
        </View>
      ) : (
        <View style={styles.calCard}>
          {/* Píldoras de meses */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.mesesRow}
          >
            {MESES_CORTOS.map((nombreMes, idx) => {
              const activo = mes === idx
              const conteo = conteoPorMes[idx]
              return (
                <Pressable
                  key={nombreMes}
                  onPress={() => {
                    setMes(idx)
                    setDiaSeleccionado(null)
                  }}
                  style={[styles.mesPill, activo && styles.mesPillActive]}
                >
                  <Text style={[styles.mesPillText, activo && styles.mesPillTextActive]}>
                    {nombreMes}
                  </Text>
                  {conteo > 0 ? (
                    <View
                      style={[styles.mesCountBadge, activo && styles.mesCountBadgeActive]}
                    >
                      <Text
                        style={[styles.mesCountText, activo && styles.mesCountTextActive]}
                      >
                        {conteo}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              )
            })}
          </ScrollView>

          {/* Navegación del mes */}
          <View style={styles.mesNavRow}>
            <Pressable style={styles.navBtn} onPress={() => cambiarMes(-1)}>
              <Ionicons name="chevron-back" size={18} color={colors.ink} />
            </Pressable>
            <Text style={styles.mesTitulo}>
              {MESES[mes]} {anio}
            </Text>
            <Pressable style={styles.navBtn} onPress={() => cambiarMes(1)}>
              <Ionicons name="chevron-forward" size={18} color={colors.ink} />
            </Pressable>
          </View>

          {/* Encabezados Lun-Dom */}
          <View style={styles.gridRow}>
            {DIAS_HEADERS.map((h, i) => (
              <View key={h} style={styles.gridHeaderCell}>
                <Text style={[styles.gridHeaderText, i >= 5 && { color: colors.amberText }]}>
                  {h}
                </Text>
              </View>
            ))}
          </View>

          {/* Celdas del mes */}
          <View style={styles.gridBody}>
            {diasMes.map((c, idx) => {
              if (c.dia === null) {
                return <View key={`empty-${idx}`} style={styles.dayCellWrap} />
              }

              const tieneFeriado = Boolean(c.feriado)
              const esBancario = c.feriado?.tipo === 'bancario'
              const seleccionado = diaSeleccionado === c.iso

              return (
                <View key={c.iso} style={styles.dayCellWrap}>
                  <Pressable
                    onPress={() => (tieneFeriado ? setDiaSeleccionado(c.iso) : null)}
                    style={[
                      styles.dayCell,
                      c.esFinde && styles.dayCellFinde,
                      tieneFeriado &&
                        (esBancario ? styles.dayCellBancario : styles.dayCellNacional),
                      c.esHoy && styles.dayCellHoy,
                      seleccionado && styles.dayCellSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNum,
                        c.esHoy && styles.dayNumHoy,
                        tieneFeriado &&
                          !c.esHoy &&
                          (esBancario ? styles.dayNumBancario : styles.dayNumNacional),
                      ]}
                    >
                      {c.dia}
                    </Text>
                    {tieneFeriado ? (
                      <View
                        style={[
                          styles.dayDot,
                          esBancario
                            ? { backgroundColor: colors.amber }
                            : { backgroundColor: colors.sky },
                        ]}
                      />
                    ) : null}
                  </Pressable>
                </View>
              )
            })}
          </View>

          {/* Leyenda */}
          <View style={styles.leyendaRow}>
            <View style={styles.leyendaItem}>
              <View style={[styles.leyendaDot, { backgroundColor: colors.amber }]} />
              <Text style={styles.leyendaText}>Bancario</Text>
            </View>
            <View style={styles.leyendaItem}>
              <View style={[styles.leyendaDot, { backgroundColor: colors.sky }]} />
              <Text style={styles.leyendaText}>Nacional</Text>
            </View>
            <View style={styles.leyendaItem}>
              <View style={[styles.leyendaDot, { borderWidth: 1.5, borderColor: colors.amber }]} />
              <Text style={styles.leyendaText}>Hoy</Text>
            </View>
          </View>

          {/* Detalle del día tocado o lista del mes */}
          {feriadoDetalle ? (
            <View style={styles.detalleCard}>
              <View style={styles.detalleHeader}>
                <Text style={styles.detalleTitulo}>
                  {formatearFechaVE(feriadoDetalle.fecha)} ({feriadoDetalle.diaNombre})
                </Text>
                <Pressable onPress={() => setDiaSeleccionado(null)} hitSlop={8}>
                  <Ionicons name="close" size={18} color={colors.inkMuted} />
                </Pressable>
              </View>
              <Text style={styles.detalleMotivo}>{feriadoDetalle.motivo}</Text>
              <Text style={styles.detalleSub}>
                {feriadoDetalle.tipo === 'bancario'
                  ? 'Lunes / Feriado Bancario (SUDEBAN)'
                  : 'Feriado Nacional'}
                {' · '}Tasa BCV valor {feriadoDetalle.diaEfectivoNombre}{' '}
                {formatearFechaVE(feriadoDetalle.fechaEfectivaBcv ?? '')}
              </Text>
            </View>
          ) : feriadosMes.length > 0 ? (
            <View style={styles.mesLista}>
              <Text style={styles.mesListaTitle}>
                Feriados de {MESES[mes]} ({feriadosMes.length})
              </Text>
              {feriadosMes.map((f) => (
                <View key={f.fecha} style={styles.mesListaItem}>
                  <Text style={styles.mesListaFecha}>
                    {formatearFechaVE(f.fecha)} · {f.diaNombre}
                  </Text>
                  <Text style={styles.mesListaMotivo}>{f.motivo}</Text>
                  <Text style={styles.mesListaValor}>
                    Valor BCV: {f.diaEfectivoNombre}{' '}
                    {formatearFechaVE(f.fechaEfectivaBcv ?? '')}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.sinFeriadosMes}>
              No hay feriados bancarios ni nacionales en {MESES[mes]} {anio}.
            </Text>
          )}
        </View>
      )}

      {/* Nota normativa */}
      <View style={styles.notaLegal}>
        <Ionicons name="scale-outline" size={18} color={colors.amberText} />
        <Text style={styles.notaLegalText}>
          <Text style={{ color: colors.ink, fontWeight: '700' }}>
            Normativa SUDEBAN y BCV:{' '}
          </Text>
          En días no bancarios y fines de semana no operan mesas de cambio interbancarias, por
          lo cual la tasa oficial publicada por el BCV rige con fecha valor del siguiente día
          hábil bancario.
        </Text>
      </View>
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
    gap: 12,
  },
  hoyBanner: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: colors.amberSoft,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  hoyIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hoyEyebrow: {
    color: colors.amberText,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  hoyTitulo: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  hoyDesc: {
    color: colors.inkMuted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
  hoyTraslado: {
    color: colors.inkFaint,
    fontSize: 11,
    marginTop: 4,
  },
  controlsCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.bg,
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  segBtnActive: {
    backgroundColor: colors.amber,
  },
  segText: {
    color: colors.inkMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  segTextActive: {
    color: colors.bg,
  },
  listSection: {
    gap: 10,
  },
  filtrosRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filtroPill: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  filtroPillActive: {
    backgroundColor: colors.amber,
    borderColor: colors.amber,
  },
  filtroText: {
    color: colors.inkMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  filtroTextActive: {
    color: colors.bg,
    fontWeight: '800',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  searchInput: {
    flex: 1,
    color: colors.ink,
    fontSize: 13,
    paddingVertical: 6,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.inkFaint,
    fontSize: 13,
  },
  feriadoCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
    gap: 4,
  },
  feriadoCardHoy: {
    borderColor: colors.amber,
    backgroundColor: colors.amberSoft,
  },
  feriadoCardPasado: {
    opacity: 0.72,
  },
  feriadoTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  feriadoFechaWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  feriadoFecha: {
    color: colors.ink,
    fontSize: 13,
    fontFamily: 'monospace',
    fontWeight: '700',
  },
  feriadoDia: {
    color: colors.inkFaint,
    fontSize: 12,
  },
  feriadoBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tipoBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
  },
  tipoBadgeBancario: {
    backgroundColor: colors.amberSoft,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  tipoBadgeNacional: {
    backgroundColor: colors.skySoft,
    borderColor: 'rgba(56, 189, 248, 0.4)',
  },
  tipoText: {
    fontSize: 10,
    fontWeight: '700',
  },
  tipoTextBancario: {
    color: colors.amberText,
  },
  tipoTextNacional: {
    color: colors.sky,
  },
  hoyPill: {
    backgroundColor: colors.amber,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  hoyPillText: {
    color: colors.bg,
    fontSize: 10,
    fontWeight: '800',
  },
  proxPill: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  proxPillText: {
    color: colors.inkMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  pasadoText: {
    color: colors.inkFaint,
    fontSize: 10,
  },
  feriadoMotivo: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  feriadoMeta: {
    color: colors.inkFaint,
    fontSize: 11,
  },
  feriadoValor: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 2,
  },
  calCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  mesesRow: {
    flexDirection: 'row',
    gap: 6,
  },
  mesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  mesPillActive: {
    backgroundColor: colors.amber,
    borderColor: colors.amber,
  },
  mesPillText: {
    color: colors.inkMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  mesPillTextActive: {
    color: colors.bg,
    fontWeight: '800',
  },
  mesCountBadge: {
    backgroundColor: colors.amberSoft,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  mesCountBadgeActive: {
    backgroundColor: colors.bg,
  },
  mesCountText: {
    color: colors.amberText,
    fontSize: 10,
    fontWeight: '700',
  },
  mesCountTextActive: {
    color: colors.amberText,
  },
  mesNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mesTitulo: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  gridRow: {
    flexDirection: 'row',
  },
  gridHeaderCell: {
    width: '14.2857%',
    alignItems: 'center',
    paddingVertical: 6,
  },
  gridHeaderText: {
    color: colors.inkFaint,
    fontSize: 11,
    fontWeight: '700',
  },
  gridBody: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellWrap: {
    width: '14.2857%',
    padding: 2,
  },
  dayCell: {
    height: 44,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayCellFinde: {
    backgroundColor: colors.surfaceSubtle,
    borderColor: 'rgba(38, 50, 70, 0.7)',
  },
  dayCellBancario: {
    backgroundColor: colors.amberSoft,
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  dayCellNacional: {
    backgroundColor: colors.skySoft,
    borderColor: 'rgba(56, 189, 248, 0.5)',
  },
  dayCellHoy: {
    borderWidth: 2,
    borderColor: colors.amber,
  },
  dayCellSelected: {
    borderWidth: 2,
    borderColor: colors.ink,
  },
  dayNum: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '600',
  },
  dayNumHoy: {
    color: colors.amberText,
    fontWeight: '800',
  },
  dayNumBancario: {
    color: colors.amberText,
    fontWeight: '800',
  },
  dayNumNacional: {
    color: colors.sky,
    fontWeight: '800',
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  leyendaRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingTop: 2,
  },
  leyendaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  leyendaDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  leyendaText: {
    color: colors.inkFaint,
    fontSize: 11,
  },
  detalleCard: {
    backgroundColor: colors.amberSoft,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    borderRadius: 12,
    padding: 12,
    gap: 3,
  },
  detalleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detalleTitulo: {
    color: colors.amberText,
    fontSize: 12,
    fontWeight: '700',
  },
  detalleMotivo: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  detalleSub: {
    color: colors.inkMuted,
    fontSize: 12,
  },
  mesLista: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  mesListaTitle: {
    color: colors.inkFaint,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  mesListaItem: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    gap: 2,
  },
  mesListaFecha: {
    color: colors.amberText,
    fontSize: 11,
    fontWeight: '700',
  },
  mesListaMotivo: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  mesListaValor: {
    color: colors.inkFaint,
    fontSize: 11,
  },
  sinFeriadosMes: {
    textAlign: 'center',
    color: colors.inkFaint,
    fontSize: 12,
    paddingVertical: 8,
  },
  notaLegal: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: colors.surfaceSubtle,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  notaLegalText: {
    flex: 1,
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: 16,
  },
})
