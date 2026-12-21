import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useShop } from "@/application/shop/shop-context";
import type { Address, CustomerSession } from "@/domain/customer/customer";
import { CustomerContext, type CustomerValue } from "./customer-context";

/** Estado de la cuenta de cliente (opcional). Va dentro de ShopProvider y no afecta a la compra como invitado. */
export function CustomerProvider({ children }: { children: ReactNode }) {
  const { ready: shopReady, customer } = useShop();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<CustomerSession | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);

  const enter = useCallback(
    async (next: CustomerSession | null) => {
      const list = next ? await customer.listAddresses().catch(() => []) : [];
      setSession(next);
      setAddresses(list);
    },
    [customer],
  );

  useEffect(() => {
    if (!shopReady) return;
    let live = true;
    void (async () => {
      try {
        const current = await customer.currentSession();
        if (live) await enter(current);
      } catch {
        // Sin cuenta o sin servidor: se sigue como invitado.
      } finally {
        if (live) setReady(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [shopReady, customer, enter]);

  const value = useMemo<CustomerValue>(
    () => ({
      ready,
      session,
      addresses,
      async register(input) {
        const result = await customer.register(input);
        if (result.session) await enter(result.session);
        return result;
      },
      async signIn(email, password) {
        const next = await customer.signIn(email, password);
        await enter(next);
        return next;
      },
      async signOut() {
        await customer.signOut();
        await enter(null);
      },
      requestPasswordReset: (email) => customer.requestPasswordReset(email),
      async updatePassword(password) {
        await customer.updatePassword(password);
        // Tras recuperar la clave, la sesión de recuperación ya es una sesión normal.
        if (!session) await enter(await customer.currentSession().catch(() => null));
      },
      async updateProfile(input) {
        setSession(await customer.updateProfile(input));
      },
      async saveAddress(input) {
        setAddresses(await customer.saveAddress(input));
      },
      async removeAddress(id) {
        setAddresses(await customer.removeAddress(id));
      },
      loadOrders: () => customer.listOrders(),
    }),
    [ready, session, addresses, customer, enter],
  );

  return <CustomerContext.Provider value={value}>{children}</CustomerContext.Provider>;
}
