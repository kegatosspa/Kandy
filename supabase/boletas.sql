-- Emisión automática de boletas. Ejecutar una vez, después de ventas.sql.
-- doc_status: null = sin intentar o emitida, emitiendo, error (se puede reintentar),
-- revisar (no se sabe si salió: hay que mirar en SimpleFactura antes de reintentar).
alter table sales
  add column if not exists doc_status text check (doc_status in ('emitiendo', 'error', 'revisar')),
  add column if not exists doc_error text,
  add column if not exists doc_at timestamptz; -- último intento de emisión
