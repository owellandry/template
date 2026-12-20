import type { Supplier, SupplierInput } from "@/domain/supplier/supplier";

export type SupplierRepository = {
  list: () => Promise<Supplier[]>;
  save: (input: SupplierInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
