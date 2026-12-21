import { useEffect, useState } from "react";
import type { SupplierOps, SupplierPortalGateway } from "@/application/ports/supplier-portal";
import { createSupplierOps, createSupplierPortal } from "@/infrastructure/supplier-portal";

let portalPromise: Promise<SupplierPortalGateway> | null = null;
let opsPromise: Promise<SupplierOps> | null = null;

/** Pasarela del portal de proveedor, creada una vez (null mientras carga). */
export function useSupplierPortal(): SupplierPortalGateway | null {
  const [gateway, setGateway] = useState<SupplierPortalGateway | null>(null);
  useEffect(() => {
    let live = true;
    portalPromise ??= createSupplierPortal();
    void portalPromise.then((value) => live && setGateway(value));
    return () => {
      live = false;
    };
  }, []);
  return gateway;
}

/** Operaciones del admin sobre proveedores (stock, feeds y cuentas), creadas una vez. */
export function useSupplierOps(): SupplierOps | null {
  const [ops, setOps] = useState<SupplierOps | null>(null);
  useEffect(() => {
    let live = true;
    opsPromise ??= createSupplierOps();
    void opsPromise.then((value) => live && setOps(value));
    return () => {
      live = false;
    };
  }, []);
  return ops;
}
