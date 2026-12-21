import type {
  AccountOrder,
  Address,
  AddressInput,
  CustomerSession,
  RegisterInput,
  RegisterResult,
} from "@/domain/customer/customer";

/**
 * Cuenta de cliente. Es independiente de `AuthGateway` (el del panel): una cuenta de
 * cliente nunca da acceso al panel y una de admin no entra por aquí.
 */
export type CustomerAccount = {
  register: (input: RegisterInput) => Promise<RegisterResult>;
  signIn: (email: string, password: string) => Promise<CustomerSession>;
  signOut: () => Promise<void>;
  currentSession: () => Promise<CustomerSession | null>;
  /** Pide el enlace de recuperación. Nunca revela si el correo tiene cuenta. */
  requestPasswordReset: (email: string) => Promise<void>;
  /** Fija una clave nueva (con la sesión de recuperación o la sesión actual). */
  updatePassword: (password: string) => Promise<void>;
  updateProfile: (input: { name: string; phone: string }) => Promise<CustomerSession>;
  listAddresses: () => Promise<Address[]>;
  saveAddress: (input: AddressInput) => Promise<Address[]>;
  removeAddress: (id: string) => Promise<Address[]>;
  listOrders: () => Promise<AccountOrder[]>;
  /** Vincula a la cuenta los pedidos anteriores hechos con su correo (verificado). Devuelve cuántos. */
  linkOrders: () => Promise<number>;
};
