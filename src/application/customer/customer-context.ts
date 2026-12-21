import { createContext, useContext } from "react";
import type { AccountOrder, Address, AddressInput, CustomerSession, RegisterInput, RegisterResult } from "@/domain/customer/customer";

export type CustomerValue = {
  /** `false` hasta saber si hay sesión de cliente. */
  ready: boolean;
  session: CustomerSession | null;
  addresses: Address[];
  register: (input: RegisterInput) => Promise<RegisterResult>;
  signIn: (email: string, password: string) => Promise<CustomerSession>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  updateProfile: (input: { name: string; phone: string }) => Promise<void>;
  saveAddress: (input: AddressInput) => Promise<void>;
  removeAddress: (id: string) => Promise<void>;
  loadOrders: () => Promise<AccountOrder[]>;
};

export const CustomerContext = createContext<CustomerValue | null>(null);

export function useCustomer(): CustomerValue {
  const value = useContext(CustomerContext);
  if (!value) throw new Error("useCustomer tiene que usarse dentro de CustomerProvider.");
  return value;
}
