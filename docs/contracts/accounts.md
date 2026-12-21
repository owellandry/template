# Cuentas de cliente (opcionales)

La compra como invitado sigue siempre disponible. Una cuenta guarda datos, direcciones y el historial de pedidos.

## Separación del panel

- Puerto propio: `src/application/ports/customer-account.ts` (`CustomerAccount`), distinto de `AuthGateway` (panel). Estado en `CustomerProvider` / `useCustomer`.
- Rutas: `/cuenta`, `/cuenta/entrar`, `/cuenta/registro`, `/cuenta/recuperar`, `/cuenta/restablecer`. El panel sigue en `/admin/entrar`.
- Con Supabase, `signIn` de cliente **rechaza** las cuentas con rol `admin` (y las cierra), y `currentSession` no trata una sesión de admin como cuenta de cliente. El login del panel sigue exigiendo rol `admin`. Las dos usan la misma sesión de Supabase Auth del navegador, así que entrar en una sustituye a la otra.
- En demo, las cuentas viven en `localStorage` (`casa-lote-customers`, sesión en `casa-lote-customer`), con la clave guardada como SHA-256 y sin tocar la sesión del panel (`casa-lote-admin`). Recuperar la clave en demo no envía correo: lleva directamente a `/cuenta/restablecer`.

## Supabase (`supabase/schema.sql`)

- Rol: el trigger `casa_lote_handle_new_user` da `customer` a todo usuario nuevo (ya existía).
- Nombre y teléfono: metadatos del usuario de Auth (`user_metadata.name`, `phone`).
- `customer_addresses`: RLS por usuario (`user_id = auth.uid()` para leer, crear, editar y borrar), una sola dirección predeterminada por usuario (índice único parcial) y límites de longitud.
- `orders.customer_id` (opcional): lo rellena `place_order` con `auth.uid()` si hay sesión; los pedidos de invitado quedan en `null`.
- Historial: RPC `my_orders()`. **No hay política RLS de lectura directa de `orders` para clientes** porque la tabla tiene `cost_cents` y `supplier_ref`; la función devuelve solo los pedidos con `customer_id = auth.uid()` y solo las columnas visibles para el cliente.
- Vincular pedidos anteriores: RPC `link_my_orders()` asigna `customer_id` a los pedidos con el mismo correo **solo si el correo de la cuenta está verificado** (`email_confirmed_at`); se llama al registrarse y al entrar. Para que sea seguro, activa «Confirm email» en Supabase Auth.
- Recuperar la clave usa `resetPasswordForEmail` con `redirectTo = <origen>/cuenta/restablecer`; añade esa URL a las «Redirect URLs» de Supabase Auth.

## Checkout

Con sesión, `CheckoutPage` precarga nombre, correo, teléfono y la dirección predeterminada (`checkoutPrefill`) y deja elegir otra dirección guardada. Sin sesión, ofrece entrar o seguir como invitado.
