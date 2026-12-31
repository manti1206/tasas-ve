# Tasas VE

<p>
  <a href="https://github.com/manti1206/tasas-ve/actions/workflows/build-apk.yml">
    <img src="https://github.com/manti1206/tasas-ve/actions/workflows/build-apk.yml/badge.svg" alt="Build APK" />
  </a>
  <img src="https://img.shields.io/badge/React_Native-Expo-000020?style=flat-square&logo=expo&logoColor=white" alt="Expo" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-f59e0b?style=flat-square" alt="License MIT" />
  </a>
</p>

App móvil independiente (**React Native + Expo + TypeScript**) para cálculos multimoneda en Venezuela, con tasas en vivo, soporte offline y calendario bancario SUDEBAN.

---

## Características Principales

- **Calculadora multimoneda:** entiende expresiones como `(300 $ + 120 €) / 3`, `850 usdt * 1,16` o `1200 $ - 340,50 €`, convierte entre **Bs, USD, EUR y USDT**, muestra cómo interpretó la operación y permite copiar cada resultado con un toque.
- **Tasas en vivo + offline:** consulta **USD y EUR (BCV)** vía `ve.dolarapi.com` y **USDT (Binance P2P)** usando la mediana de anuncios de compra y venta directamente desde el dispositivo (sin backend ni inicio de sesión). Guarda la última consulta localmente y permite fijar tasas manuales.
- **Calendario bancario SUDEBAN (2025–2027):** lista y cuadrícula mensual de lunes bancarios y feriados nacionales, fecha valor BCV y aviso automático cuando hoy no es día hábil bancario.

---

## Descargar el `.apk` (Android)

Este proyecto incluye `.github/workflows/build-apk.yml` para compilar `tasas-ve.apk` en la nube con GitHub Actions:

1. Entra a [Releases](https://github.com/manti1206/tasas-ve/releases) para descargar directamente **`tasas-ve.apk`**.
   *(También disponible en Artifacts dentro de cada ejecución en [Actions](https://github.com/manti1206/tasas-ve/actions)).*
2. Transfiere **`tasas-ve.apk`** a tu Android y ábrelo para instalar.

> **Nota al instalar en Android:** la primera vez, el sistema pedirá permitir *"Instalar apps de orígenes desconocidos"* para el navegador o administrador de archivos desde el que abras el `.apk`.

---

## Desarrollo Local

```bash
git clone https://github.com/manti1206/tasas-ve.git
cd tasas-ve
npm install
npm start
```

Escanea el código QR desde **Expo Go** (si no conecta por Wi-Fi, usa `npx expo start --tunnel`).

### Alternativa: generar el `.apk` con Expo EAS Build

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

---

## Verificación Local

```bash
npm run typecheck   # Verifica tipos TypeScript
npm test            # Pruebas unitarias de la calculadora y el calendario SUDEBAN
```

---

## Licencia

Distribuido bajo la licencia [MIT](./LICENSE).
