import { useId } from "react";

export type ChartDatum = { label: string; value: number; display: string };

type Props = {
  title: string;
  description: string;
  data: ChartDatum[];
};

const W = 640;
const H = 220;
const PAD = { top: 16, right: 12, bottom: 34, left: 12 };

/**
 * Barras verticales en SVG propio. Es accesible: tiene título y descripción, y cada gráfica
 * se acompaña de su tabla con los mismos datos (ver `ReportsPage`). Los colores salen de la paleta.
 */
export function BarChart({ title, description, data }: Props) {
  const id = useId();
  const max = Math.max(1, ...data.map((entry) => entry.value));
  const inner = W - PAD.left - PAD.right;
  const slot = data.length === 0 ? inner : inner / data.length;
  const barWidth = Math.min(56, slot * 0.62);
  const baseline = H - PAD.bottom;
  const top = PAD.top;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="chart-svg">
        <title id={`${id}-t`}>{title}</title>
        <desc id={`${id}-d`}>{description}</desc>
        <line x1={PAD.left} x2={W - PAD.right} y1={baseline} y2={baseline} className="chart-axis" />
        {data.map((entry, index) => {
          const height = entry.value <= 0 ? 0 : Math.max(2, ((baseline - top) * entry.value) / max);
          const x = PAD.left + slot * index + (slot - barWidth) / 2;
          return (
            <g key={entry.label}>
              <rect x={x} y={baseline - height} width={barWidth} height={height} rx={4} className="chart-bar">
                <title>{`${entry.label}: ${entry.display}`}</title>
              </rect>
              <text x={x + barWidth / 2} y={baseline - height - 5} textAnchor="middle" className="chart-value">
                {entry.display}
              </text>
              <text x={x + barWidth / 2} y={H - 12} textAnchor="middle" className="chart-label">
                {entry.label}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** Barras horizontales para rankings (piezas, proveedores). */
export function HBarChart({ title, description, data }: Props) {
  const id = useId();
  const max = Math.max(1, ...data.map((entry) => entry.value));
  const rowH = 30;
  const labelW = 170;
  const height = Math.max(40, data.length * rowH + 8);
  const barMax = W - labelW - 90;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="chart-svg">
        <title id={`${id}-t`}>{title}</title>
        <desc id={`${id}-d`}>{description}</desc>
        {data.map((entry, index) => {
          const y = 4 + index * rowH;
          const width = entry.value <= 0 ? 0 : Math.max(2, (barMax * entry.value) / max);
          return (
            <g key={entry.label}>
              <text x={0} y={y + 18} className="chart-label">
                {entry.label.length > 24 ? `${entry.label.slice(0, 23)}…` : entry.label}
              </text>
              <rect x={labelW} y={y + 4} width={width} height={rowH - 12} rx={4} className="chart-bar" />
              <text x={labelW + width + 6} y={y + 18} className="chart-value">
                {entry.display}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
