export type Brand = {
  name: string;
  supportEmail: string;
  bankHolder: string;
  bankIban: string;
};

export const defaultBrand: Readonly<Brand> = {
  name: "Casa Lote",
  supportEmail: "hola@tu-dominio.com",
  bankHolder: "Tu nombre o el de tu empresa",
  bankIban: "ES00 0000 0000 0000 0000 0000",
};

export const brand: Brand = { ...defaultBrand };

export function applyBrand(next: Partial<Brand>): void {
  Object.assign(brand, next);
}

export const demoPassword = "lote";
