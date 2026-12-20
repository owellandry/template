export type Supplier = {
  id: string;
  name: string;
  contactEmail: string;
  country: string;
  leadDays: number;
  notes: string;
  active: boolean;
  createdAt: string;
};

export type SupplierInput = Omit<Supplier, "id" | "createdAt"> & {
  id?: string;
};
