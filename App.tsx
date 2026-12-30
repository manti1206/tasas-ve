import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { colors } from './src/theme'
import { useTasas } from './src/hooks/useTasas'
import { CalculadoraScreen } from './src/screens/CalculadoraScreen'
import { TasasScreen } from './src/screens/TasasScreen'
import { CalendarioSudebanScreen } from './src/screens/CalendarioSudebanScreen'

type TabKey = 'calculadora' | 'tasas' | 'sudeban'

const TABS: Array<{
  key: TabKey
  label: string
  icon: keyof typeof Ionicons.glyphMap
  iconActive: keyof typeof Ionicons.glyphMap
}> = [
  {
    key: 'calculadora',
    label: 'Calculadora',
    icon: 'calculator-outline',
    iconActive: 'calculator',
  },
  {
    key: 'tasas',
    label: 'Tasas',
    icon: 'trending-up-outline',
    iconActive: 'trending-up',
  },
  {
    key: 'sudeban',
    label: 'SUDEBAN',
    icon: 'calendar-outline',
    iconActive: 'calendar',
  },
]

function MainApp() {
  const [tab, setTab] = useState<TabKey>('calculadora')
  const estado = useTasas()

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      {/* Encabezado */}
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.logoBadge}>
            <Ionicons name="cash-outline" size={18} color={colors.bg} />
          </View>
          <View>
            <Text style={styles.title}>Tasas VE</Text>
            <Text style={styles.subtitle}>BCV · Binance P2P · SUDEBAN</Text>
          </View>
        </View>
      </View>

      {/* Contenido de la pestaña activa */}
      <View style={styles.body}>
        {tab === 'calculadora' ? (
          <CalculadoraScreen
            estado={estado}
            onIrSudeban={() => setTab('sudeban')}
            onIrTasas={() => setTab('tasas')}
          />
        ) : null}
        {tab === 'tasas' ? (
          <TasasScreen estado={estado} onIrSudeban={() => setTab('sudeban')} />
        ) : null}
        {tab === 'sudeban' ? <CalendarioSudebanScreen /> : null}
      </View>

      {/* Barra inferior de navegación */}
      <View style={styles.tabBar}>
        {TABS.map((item) => {
          const active = tab === item.key
          return (
            <Pressable
              key={item.key}
              style={styles.tabItem}
              onPress={() => setTab(item.key)}
            >
              <View style={[styles.tabIconWrap, active && styles.tabIconWrapActive]}>
                <Ionicons
                  name={active ? item.iconActive : item.icon}
                  size={20}
                  color={active ? colors.amberText : colors.inkFaint}
                />
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {item.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </SafeAreaView>
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  subtitle: {
    color: colors.inkFaint,
    fontSize: 11,
    fontWeight: '600',
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  tabIconWrap: {
    paddingHorizontal: 18,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tabIconWrapActive: {
    backgroundColor: colors.amberSoft,
  },
  tabLabel: {
    color: colors.inkFaint,
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: colors.amberText,
    fontWeight: '700',
  },
})
