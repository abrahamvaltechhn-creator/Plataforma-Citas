# Plan: Continuing Development - Plataforma-Citas

## Repository Status ✅
- **Cloned**: `abrahamvaltechhn-creator/Plataforma-Citas` 
- **Location**: `C:\Users\USER\.gemini\antigravity\brain\a2d03bc5-d922-498a-816c-ce058d89df04\scratch\Plataforma-Citas`
- **Dependencies**: `npm install` completed (112 packages)
- **Build**: `npm run build` completed successfully (0 errors, PWA generated)
- **Tech Stack**: React 18 + Vite + Tailwind CSS + Supabase + GitHub Actions

## 6 Prioritized Tasks from AGENTS.md Roadmap

### Task 1: Autenticación real con Supabase Auth en `/admin`
- **Priority**: High - Core functionality
- **Files affected**: `src/App.jsx`, `src/components/AdminPanel.jsx`, `src/lib/config.js`, `.env.example`
- **Action**: Implement Supabase Auth login/signup for `/admin` route while maintaining localStorage fallback mode when `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` are not set
- **Security**: Never hardcode `SUPABASE_SERVICE_ROLE_KEY` in `src/` - only use in `api/*.js` and `scripts/*.mjs`

### Task 2: Endpoint seguro `api/appointment-by-token.js` + políticas RLS
- **Priority**: High - Critical API endpoint
- **Files affected**: `api/appointment-by-token.js`, `supabase/schema.sql`
- **Action**: 
  - Verify current endpoint properly filters by `access_token` (already implemented ✅)
  - Add RLS policies to `supabase/schema.sql` to restrict `anon` role from mass-reading `appointments`
  - Ensure client access is strictly filtered by `access_token` via RPC or serverless endpoint
- **Current state**: Endpoint already exists and works; needs RLS policy refinement

### Task 3: Migración de base64 a Supabase Storage privado (`receipts`)
- **Priority**: Medium - Storage optimization
- **Files affected**: `api/send-whatsapp.js`, `api/whatsapp-webhook.js`, `src/lib/imageCompress.js`, `supabase/storage`
- **Action**: 
  - Migrate receipt/comprobante images from base64 in PostgreSQL to Supabase Storage bucket `receipts` (already private ❌)
  - Implement signed URL generation with expiration
  - Update all references to use Storage API instead of base64 data URLs
  - Compress images on client before upload using `imageCompress.js`

### Task 4: Helper unificado de fecha `America/Tegucigalpa` (`UTC-6`)
- **Priority**: High - Critical for scheduling
- **Files affected**: Multiple frontend/components, `api/*.js`, `scripts/send-reminders.mjs`, `.github/workflows/daily-reminders.yml`
- **Action**: 
  - Create centralized date utility function that always uses `America/Tegucigalpa` timezone
  - Apply consistently in: "hoy", "mañana", recordatorio a las 8:00 AM UTC-6, cierre del mismo día
  - Verify cron runs at `14:00 UTC` (8:00 AM Honduras) in GitHub Actions workflow
  - Check all `appointment_date` comparisons use same timezone

### Task 5: Íconos PNG `192x192` y `512x512` para instalación óptima
- **Priority**: Low - PWA quality
- **Files affected**: `vite.config.js`, `public/manifest.json`, assets folder
- **Action**: 
  - Generate or obtain 192x192 and 512x512 PNG icons
  - Configure `vite-plugin-pwa` with proper icon sizes
  - Ensure `apple-touch-icon` PNG for iOS and Android manifest icons
  - Test PWA installation on both platforms

### Task 6: Personalización final
- **Priority**: Medium - Business configuration
- **Files affected**: `.env.example`, `src/App.jsx` (salon name), `supabase/schema.sql` (bank accounts), `src/components/AdminPanel.jsx`
- **Action**: 
  - Set `VITE_SALON_NAME` (currently `[Nombre del Salón]` placeholder)
  - Add real bank account details via admin panel (currently placeholder JSON in `settings` table)
  - Configure `ADMIN_EMAIL` for notifications
  - Define definitive WhatsApp provider: `meta` (Meta Cloud API) or `evolution` (Evolution API/Baileys)
  - If `meta`: set `WHATSAPP_PROVIDER=meta` and configure webhook verify token
  - If `evolution`: note requires host persistent (doesn't run on Vercel)

## Immediate Next Steps

1. **Configure `.env.example`** with proper variable names and documentation (no real secrets)
2. **Set up Supabase project** and run `supabase/schema.sql`
3. **Define WhatsApp provider** (meta recommended for $0/month cost)
4. **Add salon name and admin email**
5. **Run build verification** after each change
6. **Audit git diff** for accidental secret exposure

## Build & Security Commands (verify before committing)

```bash
# Build
npm run build

# Check for syntax errors in API scripts
node --check api/appointment-by-token.js
node --check scripts/send-reminders.mjs

# Git secret audit
git diff --cached | grep -i "key\|token\|password\|secret" || echo "No secrets found"

# Timezone verification
# Ensure all date logic uses America/Tegucigalpa (UTC-6)
```

## Success Criteria
- [ ] `/admin` works with Supabase Auth OR falls back to localStorage demo mode
- [ ] `api/appointment-by-token.js` securely filters by access_token with proper RLS
- [ ] Receipt images stored in Supabase Storage `receipts` bucket with signed URLs
- [ ] All date comparisons consistently use `America/Tegucigalpa` timezone
- [ ] PWA installs successfully on iOS and Android with proper icons
- [ ] Salon name, admin email, and bank accounts are configured
- [ ] `npm run build` produces 0 errors
- [ ] No secrets in git diff or source code (`src/`)

---
*Plan generated based on AGENTS.md roadmap inspection of cloned repository Plataforma-Citas*