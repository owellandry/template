# Veri*factu: lo que hay y lo que falta

> **Esto NO es un sistema de facturación homologado y NO envía nada a la AEAT.** Es la parte local y
> verificable de un registro de facturación. Antes de facturar de verdad, revísalo con un asesor fiscal
> y, si estás obligado, usa un software de facturación (SIF) que declare su conformidad.

## Qué hay

- **Registro por factura** (`invoice_records`): cada vez que se emite una factura (`issue_invoice`, o la
  demo) se crea un registro con emisor (NIF de Ajustes), número de factura (`F2026-0001`), fecha de
  expedición (`dd-mm-aaaa`), tipo de factura, cuota total de IVA, importe total, huella anterior, marca de
  tiempo con huso y **huella SHA-256 encadenada**.
- **Huella** (`src/domain/invoice/verifactu.ts`, y el mismo cálculo en `issue_invoice` en
  `supabase/schema.sql`): SHA-256 en hexadecimal mayúsculas sobre
  `IDEmisorFactura=…&NumSerieFactura=…&FechaExpedicionFactura=…&TipoFactura=…&CuotaTotal=…&ImporteTotal=…&Huella=<anterior>&FechaHoraHusoGenRegistro=…`.
  El primer registro lleva `Huella=` vacía. Importes con punto y dos decimales.
- **Inmutabilidad**: `invoice_records` tiene RLS activada, solo una política de lectura para admins, sin
  permisos de escritura para `authenticated` y un trigger que rechaza `UPDATE`, `DELETE` y `TRUNCATE`
  incluso al dueño de la tabla. Nadie (tampoco un admin) la modifica desde la API. Un `service_role` o el
  propietario de la base de datos todavía podrían eludirlo con DDL: es un control razonable, no una
  garantía criptográfica; por eso existe `verifyChain()`, que recorre la cadena y detecta cambios.
- **QR de cotejo** en la factura imprimible (`/admin/pedidos/:id/factura`): URL
  `…/wlpl/TIKE-CONT/ValidarQR?nif=&numserie=&fecha=&importe=` generada con la librería
  `qrcode-generator` (pequeña, sin dependencias) y dibujada como SVG.

## Qué hay que VERIFICAR con la especificación oficial

Todo esto está escrito de memoria de la normativa y parametrizado (constantes al principio de
`verifactu.ts`, marcadas con `VERIFICAR`). Comprueba contra la documentación técnica vigente de la AEAT
(Orden HAC/1177/2024, Real Decreto 1007/2023 y las especificaciones de huella y de QR):

1. La lista y el **orden de los campos** de la huella del registro de alta (`ALTA_HASH_FIELDS`) y su
   formato exacto (separadores, nombres, mayúsculas, codificación, trato de campos vacíos).
2. El formato de **fecha de expedición** y de **fecha-hora con huso** (aquí `dd-mm-aaaa` y
   `AAAA-MM-DDThh:mm:ss+hh:mm` en Europe/Madrid).
3. La **URL base y los parámetros del QR** (producción y pruebas), y las reglas de tamaño, nivel de
   corrección y texto que debe acompañar al código.
4. El **tipo de factura**: se usa `F2` (simplificada, sin datos del destinatario). Si facturas a
   empresas o con NIF del cliente necesitas `F1` y los datos del destinatario.
5. El cálculo de la **cuota total** (aquí: IVA por línea, redondeado por línea, sumado) frente al
   desglose por tipos que pide el registro.

## Qué falta (y no está implementado a propósito)

- **Envío a la AEAT** (modalidad Veri*factu) o conservación con firma (modalidad no verificable):
  requiere certificado electrónico, alta del sistema informático y declaración responsable del productor.
- **Registros de anulación y de subsanación**: aquí solo hay registros de alta. Una factura emitida no se
  anula desde la app.
- **Facturas anteriores**: las emitidas antes de esta función no tienen registro ni huella.
- **Evento y trazabilidad del sistema** (registro de eventos, versión del SIF, identificador del productor).
- **Facturas rectificativas**, varios tipos de IVA en una factura, exenciones, recargo de equivalencia.
- **Exportación/respaldo**: el respaldo del panel no incluye `invoice_records`; los backups de Supabase sí.
- **Homologación**: este software no declara ser un SIF conforme.

## Cómo probarlo

`bun run test` ejecuta `tests/verifactu.test.ts` (vector fijo de SHA-256, cadena, detección de
alteraciones, URL del QR y matriz del QR) y `tests/demo-invoice-records.test.ts` (cadena en la demo). La
política RLS y el trigger de inmutabilidad no se pueden probar sin Postgres: para comprobarlos, tras
ejecutar el esquema, intenta `update public.invoice_records set hash = 'x'` desde el editor SQL (debe
fallar con «Los registros de facturación no se pueden modificar ni borrar.»).
