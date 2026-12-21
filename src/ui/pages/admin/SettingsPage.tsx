import { Link, useSearchParams } from "react-router-dom";
import { useTitle } from "@/ui/hooks/use-title";
import { AppearanceSettings } from "./settings/AppearanceSettings";
import { BackupSettings } from "./settings/BackupSettings";
import { BrandSettings } from "./settings/BrandSettings";
import { DataSettings } from "./settings/DataSettings";
import { PaymentsSettings } from "./settings/PaymentsSettings";
import { SaleSettings } from "./settings/SaleSettings";
import { ShippingSettings } from "./ShippingSettings";

const SECTIONS = [
  ["marca", "Marca"],
  ["envio", "Envío"],
  ["pagos", "Pagos"],
  ["datos", "Datos"],
  ["apariencia", "Apariencia"],
  ["respaldo", "Respaldo"],
] as const;

type SectionId = (typeof SECTIONS)[number][0];

function isSection(value: string | null): value is SectionId {
  return SECTIONS.some(([id]) => id === value);
}

export function SettingsPage() {
  const [params] = useSearchParams();
  const raw = params.get("seccion");
  const section: SectionId = isSection(raw) ? raw : "marca";
  const label = SECTIONS.find(([id]) => id === section)?.[1] ?? "Ajustes";
  useTitle(`Ajustes · ${label}`);

  return (
    <div className="page">
      <p className="eyebrow">Ajustes</p>
      <h1>Cómo funciona la tienda</h1>
      <nav className="settings-tabs" aria-label="Secciones de ajustes">
        {SECTIONS.map(([id, name]) => (
          <Link key={id} to={`/admin/ajustes?seccion=${id}`} aria-current={id === section ? "page" : undefined}>
            {name}
          </Link>
        ))}
      </nav>
      <div className="settings-wrap">
        {section === "marca" ? <BrandSettings /> : null}
        {section === "envio" ? (
          <>
            <SaleSettings />
            <ShippingSettings />
          </>
        ) : null}
        {section === "pagos" ? <PaymentsSettings /> : null}
        {section === "datos" ? <DataSettings /> : null}
        {section === "apariencia" ? <AppearanceSettings /> : null}
        {section === "respaldo" ? <BackupSettings /> : null}
      </div>
    </div>
  );
}
