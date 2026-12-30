# Tasas VE

App móvil independiente (React Native + Expo + TypeScript) con:

- **Calculadora multimoneda:** entiende expresiones como `(300 $ + 120 €) / 3`, `850 usdt * 1,16` o `1200 $ - 340,50 €`, convierte entre **Bs, USD, EUR y USDT**, muestra cómo interpretó la cuenta y permite copiar cada resultado con un toque.
- **Tasas en vivo + offline:** consulta **USD y EUR (BCV)** vía `ve.dolarapi.com` y **USDT (Binance P2P)** usando la mediana de anuncios de compra y venta directamente desde el teléfono (sin Supabase ni inicio de sesión). Guarda la última consulta en el dispositivo y permite fijar tasas manuales.
- **Calendario bancario SUDEBAN (2025–2027):** lista y cuadrícula mensual de lunes bancarios y feriados nacionales, fecha valor BCV y aviso automático cuando hoy no es día hábil bancario.

---

## Generar el `.apk` con GitHub Actions (sin Android Studio y sin web de Expo)

Este proyecto ya incluye `.github/workflows/build-apk.yml` para compilar `tasas-ve.apk` gratis en la nube de GitHub.

1. Entra a https://github.com/new y crea un repositorio vacío (puede ser **Privado**), por ejemplo `tasas-ve`. **No** marques README ni `.gitignore`.
2. Sube esta carpeta desde PowerShell:
   ```powershell
   cd "C:\Users\USUARIO\Desktop\tasas-ve"
   git remote add origin https://github.com/<TU-USUARIO>/tasas-ve.git
   git push -u origin main
   ```
3. En tu repositorio de GitHub entra a la pestaña **Actions** y espera a que **Compilar APK Android** termine en verde.
4. Para bajar el **`.apk` directo (sin `.zip`)**, ve a la sección **Releases** en la columna derecha de tu repositorio y descarga **`tasas-ve.apk`**.
   *(También queda disponible comprimido en `.zip` dentro de *Artifacts* en la ejecución de Actions).*
5. Pasa **`tasas-ve.apk`** a tu Android (por WhatsApp, Telegram o cable) y tócalo para instalar.

> **Nota al instalar en Android:** la primera vez, el teléfono pedirá permitir *"Instalar apps de orígenes desconocidos"* para el navegador o administrador de archivos desde el que abras el `.apk`.

---

## Alternativa: generar el `.apk` con Expo EAS Build

```powershell
cd "C:\Users\USUARIO\Desktop\tasas-ve"
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

---

## Probar en tu celular mientras desarrollas (Expo Go)

```powershell
cd "C:\Users\USUARIO\Desktop\tasas-ve"
npm start
```
Escanea el QR **desde dentro de la app Expo Go** (si no conecta por Wi-Fi, usa `npx expo start --tunnel`).

---

## Verificación local

```powershell
npm run typecheck   # Verifica tipos TypeScript
npm test            # Pruebas unitarias de la calculadora y el calendario SUDEBAN
```
