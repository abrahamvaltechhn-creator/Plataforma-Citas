---
description: Reglas de workspace, arquitectura, seguridad y verificación de build para Plataforma-Citas (PWA salón de uñas).
---

# AGENTS.md — Plataforma-Citas (Salón de Uñas)

Regla permanente del repositorio `abrahamvaltechhn-creator/Plataforma-Citas`.
Antigravity carga este archivo automáticamente en cada conversación dentro del workspace.

## 1. Misión y alcance

PWA instalable en iPhone y Android, responsiva para móvil y escritorio, desplegable con **costo \$0/mes** usando herramientas gratuitas/open-source, para un **salón de uñas** que atiende por WhatsApp, trabaja con citas y valida anticipos por transferencia bancaria.

Dos vistas principales:
1. **Vista Clienta (`/`)** — Enlace único enviado por WhatsApp (`/?token=<access_token>`), sin registro ni contraseña obligatoria.
2. **Panel Administrador (`/admin`)** — Cotizaciones, validación manual de transferencias, agenda activa, ingresos/historial, mensajería unificada del chatbot y cuentas bancarias.

## 2. Reglas de negocio (no negociables)

- **Horario fijo:** únicamente **Lunes a Sábado** (`isodow` 1–6; domingos bloqueados en frontend y DB).
- **4 bloques por día:** `08:00` (8:00 AM), `12:00` (12:00 PM), `14:00` (2:00 PM), `17:00` (5:00 PM).
- **Sin doble reserva:** mantener el índice único parcial en PostgreSQL sobre `(appointment_date, time_slot)` para citas activas.
- **Autorización previa obligatoria:** **NUNCA** exponer el monto del anticipo ni las cuentas bancarias a la clienta antes de que la administradora revise la solicitud (servicio, manos/pies/completo, variantes, retiro previo y foto de referencia) y autorice explícitamente la cotización.
- **Validación manual de anticipo:** la clienta sube la captura del comprobante; el estado pasa a `COMPROBANTE_EN_VALIDACION` y su barra de progreso se actualiza en tiempo real (Supabase Realtime) cuando la administradora aprueba o rechaza manualmente el crédito en su banco.
- **Recordatorio automático (24 h antes):** cron diario en GitHub Actions que envía WhatsApp a la clienta y notifica al administrador (correo + registro) que ya se avisó.
- **Cierre solo el mismo día:** el botón **Marcar completada** se habilita únicamente cuando `appointment_date === hoy` en zona horaria `America/Tegucigalpa` (`UTC-6`) y `status === 'CONFIRMADA'`. Al ejecutarlo, registra el ingreso, mueve la cita al historial y envía WhatsApp de agradecimiento solicitando feedback.
- **Ingresos reales:** el resumen financiero suma únicamente citas con `status === 'COMPLETADA'`.
- **Idioma:** todos los textos visibles de la interfaz y mensajes del bot deben ir en **español**.

## 3. Máquina de estados

```text
SOLICITUD_RECIBIDA
  └─(admin autoriza total y anticipo)──► COTIZACION_ENVIADA
        └─(clienta sube comprobante)────► COMPROBANTE_EN_VALIDACION
              ├─(admin verifica banco)──► CONFIRMADA
              │     └─(cron 1 día antes: set reminded_at + WhatsApp + correo admin)
              │     └─(botón solo día de cita)──► COMPLETADA (suma ingreso + pide feedback)
              └─(admin rechaza)─────────► RECHAZADA
```

No omitir estados ni permitir saltos directos de `SOLICITUD_RECIBIDA` a `COMPROBANTE_EN_VALIDACION` o `CONFIRMADA`.

## 4. Stack gratuito (\$0/mes)

| Capa | Tecnología | Restricción |
| --- | --- | --- |
| Frontend PWA | React 18 + Vite + Tailwind CSS + `vite-plugin-pwa` | Vercel / Cloudflare Pages gratis; mantener compatibilidad iOS (`apple-touch-icon` PNG) y Android. |
| Serverless | Vercel Functions (`api/*.js`) | `notify-email.js`, `send-whatsapp.js`, `whatsapp-webhook.js`. |
| DB / Auth / Storage / Realtime | Supabase (PostgreSQL) | 500 MB DB, 1 GB Storage (comprimir imágenes en cliente), 200 conexiones Realtime. Se pausa tras 7 días sin uso (cubierto por keep-alive del cron). |
| Correo admin | Resend o Nodemailer + Gmail SMTP | Resend: 3,000/mes (100/día). Gmail SMTP usa contraseña de aplicación. |
| WhatsApp | Meta Cloud API (`WHATSAPP_PROVIDER=meta`) o Evolution API (`WHATSAPP_PROVIDER=evolution`) | Meta: 1,000 mensajes de servicio gratis/mes por número. Evolution API requiere host persistente (no corre en Vercel). |
| Cron diario | GitHub Actions | `.github/workflows/daily-reminders.yml` a las `14:00 UTC` (8:00 AM `UTC-6`). |

No introducir librerías pagas ni servicios que exijan tarjeta obligatoria sin advertirlo y pedir aprobación explícita.

## 5. Estructura del proyecto

- `.env.example` — Contrato de variables públicas (`VITE_*`) y privadas (Vercel API / GitHub Secrets).
- `.github/workflows/daily-reminders.yml` — Cron diario (recordatorios + keep-alive Supabase).
- `api/` — Endpoints serverless (`notify-email.js`, `send-whatsapp.js`, `whatsapp-webhook.js`).
- `scripts/send-reminders.mjs` — Script Node.js de recordatorios 24 h antes.
- `supabase/schema.sql` — Tablas (`settings`, `services`, `appointments`, `conversations`, `messages`), constraints, RLS, bucket privado `receipts` y Realtime.
- `src/` — `App.jsx`, `lib/` (`config.js`, `imageCompress.js`, `store.js`, `supabase.js`), `components/` (`StatusBar.jsx`, `ClientView.jsx`, `AdminPanel.jsx`).

## 6. Reglas de seguridad (obligatorias)

- **Secretos y credenciales:** nunca hardcodear claves, tokens, contraseñas ni cuentas bancarias reales en el código. Usar únicamente variables de entorno y documentar cada nueva variable en `.env.example` sin valor real.
- **`SERVICE_ROLE_KEY` solo en servidor:** `SUPABASE_SERVICE_ROLE_KEY` jamás debe importarse ni usarse dentro de `src/` ni prefijarse con `VITE_`. Solo vive en `api/*.js` y `scripts/*.mjs`.
- **Protección de `/admin`:** cuando Supabase esté configurado, exigir sesión válida de Supabase Auth (email/contraseña) antes de renderizar `AdminPanel.jsx` o ejecutar acciones administrativas. Preservar el modo demo local (`localStorage`) únicamente cuando faltan `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
- **RLS estricto para clientas:** no otorgar permisos de lectura/escritura masiva al rol `anon` sobre `appointments`, `conversations` o `messages`. Todo acceso de la clienta debe filtrarse estrictamente por `access_token` (vía RPC segura o endpoint serverless `api/appointment-by-token.js`).
- **Archivos en Storage privado:** subir fotos de referencia y comprobantes comprimidos al bucket privado `receipts` y devolver URLs firmadas con expiración; nunca guardar imágenes grandes en base64 dentro de PostgreSQL ni hacer público el bucket de comprobantes.
- **Validación de entrada y webhooks:** validar tipo/tamaño de archivos en cliente y servidor, sanear entradas de formulario antes de guardar o enviar por correo HTML, y verificar `META_WEBHOOK_VERIFY_TOKEN` (y firma si aplica) en `api/whatsapp-webhook.js`.
- **Datos bancarios ocultos pre-cotización:** verificar también del lado del servidor/API que `bank_accounts` y `deposit_amount` no se devuelvan mientras `status === 'SOLICITUD_RECIBIDA'`.

## 7. Verificación de build y entrega

Antes de dar por cerrada cualquier tarea:

1. **Build limpio:** ejecutar `npm run build` y confirmar **0 errores** de compilación/empaquetado.
2. **Chequeo de sintaxis en API/scripts:** validar que los archivos modificados en `api/*.js` y `scripts/*.mjs` no tengan errores (`node --check <archivo>`).
3. **Auditoría rápida de seguridad:** confirmar que `git diff` no incluya secretos, archivos `.env`, ni `SUPABASE_SERVICE_ROLE_KEY` en código de cliente (`src/`).
4. **Zona horaria:** verificar que cualquier lógica de "hoy" o "mañana" use `America/Tegucigalpa` (`UTC-6`).
5. **Reporte final conciso:** indicar exactamente qué archivos se crearon/modificaron, el resultado de `npm run build` y los pasos concretos para probar el cambio.

## 8. Roadmap de pendientes prioritarios

1. Autenticación real con Supabase Auth en `/admin` (manteniendo fallback de modo demo local).
2. Endpoint seguro `api/appointment-by-token.js` + ajuste de políticas RLS en `supabase/schema.sql`.
3. Migración de base64 a Supabase Storage privado (`receipts`) con URLs firmadas.
4. Helper unificado de fecha `America/Tegucigalpa` (`UTC-6`) en frontend, API y cron.
5. Íconos PNG `192x192` y `512x512` para instalación óptima en iOS/Android.
6. Personalización final (nombre del salón, cuentas bancarias reales, `ADMIN_EMAIL`, proveedor definitivo de WhatsApp).

## 9. Forma de trabajo del agente

- Inspecciona el repositorio local antes de proponer o aplicar cambios.
- Para tareas que toquen 3 o más archivos, seguridad, SQL o API, presenta primero un plan claro antes de editar.
- Haz cambios pequeños, modulares y enfocados en la tarea pedida; no refactorices código que ya funciona sin necesidad.
