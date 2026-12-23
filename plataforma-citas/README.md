# Plataforma de Citas · Salón de Uñas (PWA + Bot WhatsApp + Admin)

Proyecto listo para subir a `abrahamvaltechhn-creator/Plataforma-Citas` y desplegar con costo **$0/mes** (Vercel + Supabase + GitHub Actions + Resend/Gmail SMTP).

## Subir al repositorio

```bash
git init
git add .
git commit -m "feat: PWA inicial citas salon de unas"
git branch -M main
git remote add origin https://github.com/abrahamvaltechhn-creator/Plataforma-Citas.git
git push -u origin main
```

## Probar en local (sin configurar Supabase aún)

```bash
npm install
npm run dev
```

Si no defines `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`, la app arranca en **Modo demo local** usando `localStorage` para probar ambos lados (Clienta y Admin) al instante.

## Puesta en producción ($0/mes)

1. **Supabase**: crea un proyecto gratis y ejecuta `supabase/schema.sql` en el SQL Editor.
2. **Variables**: copia `.env.example` a `.env` (y agrega las mismas en Vercel y en *Settings → Secrets and variables → Actions* de GitHub).
3. **Vercel**: importa el repo `Plataforma-Citas` desde GitHub y despliega.
4. **Recordatorios 1 día antes**: el workflow `.github/workflows/daily-reminders.yml` corre todos los días a las 8:00 AM (hora Honduras, `14:00 UTC`), envía el WhatsApp a la clienta, avisa por correo al administrador y mantiene activo el proyecto de Supabase.
5. **WhatsApp**: define `WHATSAPP_PROVIDER=meta` (Cloud API oficial) o `WHATSAPP_PROVIDER=evolution` (Evolution API / Baileys).

## Pendientes por personalizar

- Nombre del salón (`VITE_SALON_NAME` y tabla `settings`)
- Cuentas bancarias reales (desde la pestaña **Cuentas** en el panel Admin)
- Correo del administrador (`ADMIN_EMAIL`)
