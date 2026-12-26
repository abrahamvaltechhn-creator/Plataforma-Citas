# Plan: Fix Missing Retry Option After Admin Rejects Comprobante

## Goal Description
The admin can reject a client's receipt/comprobante, which sets the appointment status to `RECHAZADA`. However, there is no way for the admin or client to retry/re-submit the receipt. This plan adds a `RECHAZADA → SOLICITUD_RECIBIDA` transition so the process can restart, allowing the client to upload a new comprobante.

**Problem**: When `handleReject()` is called in AdminPanel.jsx, the status becomes `RECHAZADA` permanently. The client cannot retry, and the admin cannot reset the appointment to start the cycle again.

**Solution**: 
1. Add a "Reintentar" (Retry) button that appears when status is `RECHAZADA`
2. When clicked, reset status to `SOLICITUD_RECIBIDA` and clear the receipt image URL
3. Send a WhatsApp message to the client informing them their receipt was rejected and they can try again
4. Update the state machine diagram to include the new transition

## User Review Required
- **IMPORTANT**: This changes the state machine flow. Previously rejected appointments were truly rejected. Now they can be retried.
- The admin will see a "Reintentar" button next to the "Rechazar" button when status is `RECHAZADA`
- The client will receive a WhatsApp message that their comprobante was rejected but they can try again

## Open Questions
1. Should the admin be able to add an admin_note when retrying (e.g., "Rechazado - mala calidad de imagen", and this note persists)?
2. Should the client receive a different WhatsApp message on retry vs. original rejection?
3. Should there be a limit on how many times a receipt can be rejected/retry?

## Proposed Changes

### [MODIFY] `src/components/AdminPanel.jsx`
- Modify `handleReject` function to set status to `RECHAZADA` AND add a new `handleRetry` function
- Add "Reintentar" button that appears only when `appt.status === 'RECHAZADA'`
- The retry button should:
  - Reset status to `SOLICITUD_RECIBIDA`
  - Clear `receipt_image_url` and `receipt_uploaded_at`
  - Send WhatsApp message to client: "Tu comprobante fue rechazado por [reason]. Por favor sube una nueva foto del comprobante de transferencia."
  - Keep the admin_note but add " - Reintentado" suffix if there was already a note

### [MODIFY] `src/lib/store.js`
- The `updateAppointment` function already handles status changes - no changes needed
- But we should ensure the function properly resets receipt fields when transitioning from RECHAZADA to SOLICITUD_RECIBIDA

### [MODIFY] `api/appointment-by-token.js`
- The UPLOAD_ALLOWED_STATUSES currently allows `['COTIZACION_ENVIADA', 'COMPROBANTE_EN_VALIDACION']`
- Should also allow `SOLICITUD_RECIBIDA` so clients can re-upload after a retry
- **Change**: Add `'SOLICITUD_RECIBIDA'` to the UPLOAD_ALLOWED_STATUSES array

### [MODIFY] `supabase/schema.sql`
- No SQL changes needed - the status enum already includes `RECHAZADA`
- But we could add a comment documenting the new retry flow

## Verification Plan

### Automated Tests
1. Build: `npm run build` - should produce 0 errors
2. Check syntax: `node --check api/appointment-by-token.js`
3. Manual verification steps below

### Manual Verification
1. **Setup**: Have an appointment in `RECHAZADA` status with a receipt_image_url set
2. **Admin Panel**: Navigate to the pending receipts section
3. **Verify**: Should see "Reintentar" button appear for RECHAZADA appointments
4. **Click Retry**: 
   - Status should change to `SOLICITUD_RECIBIDA`
   - Receipt image should be cleared
   - WhatsApp message sent to client
5. **Client View**: Client should receive WhatsApp and be able to submit new comprobante
6. **Re-upload**: Client uploads new receipt → status goes to `COMPROBANTE_EN_VALIDACION`
7. **Admin can then approve or reject again**

### Code Quality
- `npm run build` produces 0 errors
- No TypeScript/JS errors in modified files
- Git diff doesn't include any secrets or `.env` files

## Rollback Plan
If the change causes issues:
- Revert the `UPLOAD_ALLOWED_STATUSES` change in `api/appointment-by-token.js`
- Revert the `handleReject`/`handleRetry` changes in `AdminPanel.jsx`
- The RECHAZADA status will remain but without the retry option

---
*Plan created for fixing the missing retry option after admin rejects comprobante in Plataforma-Citas*