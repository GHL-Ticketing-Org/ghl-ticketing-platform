-- Campos de auditoría por escaneo para Google Sheets.
-- scanType: SECURITY (puerta) | WAITER (mozo)
ALTER TABLE "scan_logs" ADD COLUMN "scanType" "ScanType";
ALTER TABLE "scan_logs" ADD COLUMN "clientName" TEXT;
ALTER TABLE "scan_logs" ADD COLUMN "itemsSummary" TEXT;
