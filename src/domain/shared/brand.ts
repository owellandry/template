export const brand = {
  name: "Casa Lote",
  supportEmail: "hola@tu-dominio.com",
  bankHolder: "Tu nombre o el de tu empresa",
  bankIban: "ES00 0000 0000 0000 0000 0000",
};

export function applyBrand(next: Partial<typeof brand>): void {
  Object.assign(brand, next);
}

export const demoPassword = "lote";
