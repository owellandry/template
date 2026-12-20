import type { Product, ProductInput } from "@/domain/product/product";

export type ProductRepository = {
  list: () => Promise<Product[]>;
  save: (input: ProductInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
