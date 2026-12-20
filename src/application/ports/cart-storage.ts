import type { CartLine } from "@/domain/cart/cart";

export type CartStorage = {
  load: () => CartLine[];
  save: (lines: CartLine[]) => void;
};
