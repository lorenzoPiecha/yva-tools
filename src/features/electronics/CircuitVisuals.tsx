import { useId, useState } from "react";
import { identifyKnownPart } from "./ElectronicsExtras";
import "./circuit-visuals.css";

export const visualNumber = (n: number) =>
  Number.isFinite(n) ? Number(n.toPrecision(4)).toLocaleString("pt-BR") : "—";
export function visualOhms(n: number) {
  return n >= 1e6
    ? `${visualNumber(n / 1e6)} MΩ`
    : n >= 1e3
      ? `${visualNumber(n / 1e3)} kΩ`
      : `${visualNumber(n)} Ω`;
}
export function visualHz(n: number) {
  return n >= 1e6
    ? `${visualNumber(n / 1e6)} MHz`
    : n >= 1e3
      ? `${visualNumber(n / 1e3)} kHz`
      : `${visualNumber(n)} Hz`;
}

export function PartLookup({ initialQuery = "" }: { initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const part = identifyKnownPart(query);
  return (
    <details className="cv-lookup">
      <summary>Buscar componente ou datasheet</summary>
      <label className="text-field">
        <span>Código ou nome do componente</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ex.: NE555 ou LM317"
        />
      </label>
      {part && (
        <p>
          <strong>{part.name}</strong> · {part.type} · {part.brand}
          <br />
          <a href={part.datasheet} target="_blank" rel="noreferrer">
            Abrir datasheet
          </a>
        </p>
      )}
      {query.trim() && !part && (
        <p>
          Sem correspondência confirmada no catálogo local. Confira a inscrição
          e o encapsulamento.
        </p>
      )}
      <a
        href={`/ferramentas/pesquisador-componentes${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`}
      >
        Abrir identificador de componentes
      </a>
      {query.trim() && (
        <p>
          <a
            href={`/ferramentas/pesquisador-cis?q=${encodeURIComponent(query.trim())}`}
          >
            Pesquisar documentação de CI
          </a>
        </p>
      )}
    </details>
  );
}

function Frame({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <figure className="cv-frame">
      <svg viewBox="0 0 480 220" role="img" aria-label={title}>
        {children}
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}
const wire = (d: string) => <path className="cv-wire" d={d} />;
const label = (
  x: number,
  y: number,
  text: string,
  anchor: "start" | "middle" | "end" = "middle",
) => (
  <text className="cv-label" x={x} y={y} textAnchor={anchor}>
    {text}
  </text>
);
const resistor = (x: number, y: number) => (
  <rect
    className="cv-resistor"
    x={x - 11}
    y={y - 23}
    width="22"
    height="46"
    rx="3"
  />
);
const ground = (x: number, y: number) => (
  <g className="cv-wire">
    <path d={`M${x} ${y}v7 m-13 0h26 m-21 5h16 m-11 5h6`} />
  </g>
);

export function DividerVisual({
  input,
  r1,
  r2,
  output,
}: {
  input: number;
  r1: number;
  r2: number;
  output: number;
}) {
  return (
    <Frame title="Esquema do divisor de tensão ideal">
      <>
        {wire("M120 33H205V57 M205 103V124 M205 124V142 M205 188V197")}
        {resistor(205, 80)}
        {resistor(205, 165)}
        {wire("M205 124H350")}
        {ground(205, 197)}
        <circle className="cv-node" cx="205" cy="124" r="4" />
        <circle className="cv-node" cx="350" cy="124" r="4" />
        {label(120, 25, `Vin ${visualNumber(input)} V`)}
        {label(228, 78, `R1 ${visualOhms(r1)}`, "start")}
        {label(228, 170, `R2 ${visualOhms(r2)}`, "start")}
        {label(350, 112, `Vout ${visualNumber(output)} V`)}
      </>
    </Frame>
  );
}

export function LedVisual({
  source,
  forward,
  currentMa,
  resistance,
}: {
  source: number;
  forward: number;
  currentMa: number;
  resistance: number;
}) {
  const id = useId().replace(/:/g, "");
  const intensity = Math.max(0, Math.min(1, currentMa / 20));
  return (
    <Frame title="Circuito de LED com resistor limitador">
      <defs>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="#ffda62" stopOpacity={intensity} />
          <stop offset="1" stopColor="#ffb000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="302" cy="107" r="65" fill={`url(#${id}-glow)`} />
      {wire("M65 48H155 M201 48H335V91 M335 123V169H65 V123 M65 91V48")}
      <rect
        className="cv-resistor"
        x="155"
        y="37"
        width="46"
        height="22"
        rx="3"
      />
      <circle className="cv-source" cx="65" cy="107" r="16" />
      {label(65, 103, "+")}
      {label(65, 116, "−")}
      <path
        className="cv-led"
        d="M321 91H349L335 116Z"
        fillOpacity={0.35 + intensity * 0.65}
      />
      <path
        className="cv-wire"
        d="M319 122H351 M335 116V122 M307 96l-15 15 m0 -8v8h8 M313 107l-15 15 m0 -8v8h8"
      />
      {label(178, 26, `R ${visualOhms(resistance)}`)}
      {label(65, 190, `${visualNumber(source)} V`)}
      {label(368, 102, `Vf ${visualNumber(forward)} V`, "start")}
      {label(335, 190, `${visualNumber(currentMa)} mA`)}
    </Frame>
  );
}

export function CapacitorVisual({
  capacitance,
  voltage,
}: {
  capacitance: number;
  voltage: number;
}) {
  const id = useId().replace(/:/g, "");
  const width =
    0.85 + Math.max(-0.12, Math.min(0.2, Math.log10(capacitance / 100) * 0.06));
  const height =
    0.9 + Math.max(-0.12, Math.min(0.18, Math.log10(voltage / 16) * 0.09));
  return (
    <Frame title="Representação ilustrativa de um capacitor">
      <defs>
        <linearGradient id={`${id}-can`}>
          <stop offset="0" stopColor="#174377" />
          <stop offset="0.3" stopColor="#5195d4" />
          <stop offset="0.7" stopColor="#2463a4" />
          <stop offset="1" stopColor="#13385f" />
        </linearGradient>
      </defs>
      <g
        transform={`translate(240 110) scale(${width} ${height}) translate(-240 -110)`}
      >
        <path
          d="M206 159V202 M270 159V193"
          stroke="#aeb7c0"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <rect
          x="178"
          y="42"
          width="124"
          height="126"
          rx="16"
          fill={`url(#${id}-can)`}
        />
        <path d="M270 48H289V161H270Z" fill="#b8d3eb" opacity=".7" />
        <ellipse
          cx="240"
          cy="45"
          rx="60"
          ry="13"
          fill="#a9b5be"
          stroke="#687681"
        />
        <path d="M221 45h38 M240 38v14" stroke="#687681" strokeWidth="2" />
        <text x="221" y="99" textAnchor="middle" fill="white" fontSize="13">
          {visualNumber(capacitance)} µF
        </text>
        <text x="221" y="119" textAnchor="middle" fill="white" fontSize="12">
          {visualNumber(voltage)} V
        </text>
        <text x="279" y="104" textAnchor="middle" fill="#173e68" fontSize="19">
          −
        </text>
      </g>
    </Frame>
  );
}

export function RcCircuitVisual({
  resistance,
  capacitance,
  cutoff,
}: {
  resistance: number;
  capacitance: number;
  cutoff: number;
}) {
  return (
    <Frame title="Filtro RC passa-baixas ideal">
      <>
        {wire("M45 65H140 M186 65H420 M290 65V105 M290 125V160")}
        <rect
          className="cv-resistor"
          x="140"
          y="54"
          width="46"
          height="22"
          rx="3"
        />
        {wire("M275 105H305 M275 125H305")}
        {ground(290, 160)}
        <circle className="cv-node" cx="290" cy="65" r="4" />
        {label(45, 50, "Vin")}
        {label(420, 50, "Vout")}
        {label(163, 42, `R ${visualOhms(resistance)}`)}
        {label(315, 115, `C ${visualNumber(capacitance)} µF`, "start")}
        {label(170, 192, `fc ${visualHz(cutoff)}`)}
      </>
    </Frame>
  );
}

export function TimerCircuitVisual({ mono = false }: { mono?: boolean }) {
  return (
    <Frame
      title={
        mono
          ? "555 monoestável · esquema funcional simplificado"
          : "555 astável · esquema funcional simplificado"
      }
    >
      {wire("M85 30H240V53 M85 30V45 M85 75V90 M85 120V143 M85 163V185")}
      {!mono && (
        <>
          {wire("M85 75V82 M85 112V143 M85 82H185")}
          <rect
            className="cv-resistor"
            x="74"
            y="82"
            width="22"
            height="30"
            rx="3"
          />
          {label(66, 101, "R2", "end")}
        </>
      )}
      {mono && (
        <>
          {wire("M85 75V143 M85 90H150V75H185 M300 140H370")}
          {label(375, 144, "Trigger · 2", "start")}
        </>
      )}
      <rect
        className="cv-resistor"
        x="74"
        y="45"
        width="22"
        height="30"
        rx="3"
      />
      {label(66, 63, "R1", "end")}
      {wire("M70 143H100 M70 163H100")}
      {ground(85, 185)}
      {label(55, 155, "C", "end")}
      <rect
        className="cv-resistor"
        x="185"
        y="53"
        width="115"
        height="112"
        rx="7"
      />
      {label(242, 94, "555")}
      {label(242, 112, "3 → saída")}
      {label(242, 137, "1 → GND")}
      {label(191, 75, mono ? "6/7" : "7", "start")}
      {!mono && label(191, 151, "2/6", "start")}
      {!mono && wire("M85 143V153H150V150H185")}
      {wire("M300 109H420")}
      {label(420, 98, "Saída")}
      {label(85, 19, "VCC")}
      {label(350, 40, "Pinos 8/4 → VCC")}
      {label(350, 181, "Pino 1 → GND")}
    </Frame>
  );
}

export function CapacitorNetwork({
  values,
  parallel,
}: {
  values: number[];
  parallel: boolean;
}) {
  const shown = values.slice(0, 4);
  const n = shown.length;
  if (n < 2) return null;
  return (
    <Frame
      title={`Capacitores em ${parallel ? "paralelo" : "série"}${values.length > 4 ? " · primeiros quatro" : ""}`}
    >
      {parallel ? (
        <>
          {wire(`M70 40V${40 + (n - 1) * 38} M410 40V${40 + (n - 1) * 38}`)}
          {shown.map((v, i) => (
            <g key={i}>
              {wire(
                `M70 ${40 + i * 38}H230 M250 ${40 + i * 38}H410 M230 ${29 + i * 38}v22 M250 ${29 + i * 38}v22`,
              )}
              {label(290, 34 + i * 38, `${visualNumber(v)} µF`, "start")}
            </g>
          ))}
        </>
      ) : (
        <>
          {wire("M35 105H65 M415 105H445")}
          {shown.map((v, i) => {
            const x = 65 + i * (350 / n);
            const w = 350 / n;
            return (
              <g key={i}>
                {wire(
                  `M${x} 105H${x + w / 2 - 7} M${x + w / 2 + 7} 105H${x + w} M${x + w / 2 - 7} 90v30 M${x + w / 2 + 7} 90v30`,
                )}
                {label(x + w / 2, 78, `${visualNumber(v)} µF`)}
              </g>
            );
          })}
        </>
      )}
    </Frame>
  );
}

export function RcResponse({ cutoff }: { cutoff: number }) {
  const [decades, setDecades] = useState(0);
  const db = -10 * Math.log10(1 + 10 ** (2 * decades));
  const phase = (-Math.atan(10 ** decades) * 180) / Math.PI;
  const x = (d: number) => 54 + (d + 3) * 62;
  const y = (v: number) => 30 + (-v / 65) * 142;
  const points = Array.from({ length: 121 }, (_, i) => {
    const d = -3 + i / 20;
    return `${x(d)},${y(-10 * Math.log10(1 + 10 ** (2 * d)))}`;
  }).join(" ");
  return (
    <div className="cv-graph">
      <svg
        viewBox="0 0 480 210"
        role="img"
        aria-label="Resposta em frequência do filtro RC passa-baixas em decibéis"
      >
        {[-60, -40, -20, 0].map((v) => (
          <g key={v}>
            <path className="cv-grid" d={`M54 ${y(v)}H426`} />
            {label(46, y(v) + 4, `${v}`, "end")}
          </g>
        ))}
        {[-3, -2, -1, 0, 1, 2, 3].map((d) => (
          <g key={d}>
            <path className="cv-grid" d={`M${x(d)} 30V172`} />
            {label(x(d), 190, d === 0 ? "fc" : `10^${d}`)}
          </g>
        ))}
        {label(25, 18, "dB")}
        {label(240, 207, "Frequência relativa à frequência de corte")}
        <polyline
          points={points}
          fill="none"
          stroke="var(--accent, #28b8c9)"
          strokeWidth="3"
        />
        <path d={`M${x(0)} 30V172`} stroke="#d49b38" strokeDasharray="4 4" />
        <circle cx={x(decades)} cy={y(db)} r="5" fill="#e69d37" />
      </svg>
      <label className="cv-slider">
        Frequência de teste{" "}
        <input
          type="range"
          min="-3"
          max="3"
          step="0.05"
          value={decades}
          onChange={(e) => setDecades(Number(e.target.value))}
        />
      </label>
      <p className="cv-readout">
        {visualHz(cutoff * 10 ** decades)} · {visualNumber(db)} dB · fase{" "}
        {visualNumber(phase)}°
      </p>
    </div>
  );
}

export function PulseVisual({
  duty = 50,
  mono = false,
}: {
  duty?: number;
  mono?: boolean;
}) {
  const highEnd = 45 + (mono ? 0.35 : duty / 100) * 125;
  const path = mono
    ? `M35 137H75V42H${75 + 300 * 0.35}V137H445`
    : `M45 137V42H${highEnd}V137H170V42H${highEnd + 125}V137H295V42H${highEnd + 250}V137H445`;
  return (
    <div className="cv-graph">
      <svg
        viewBox="0 0 480 175"
        role="img"
        aria-label={
          mono
            ? "Pulso monoestável ilustrativo"
            : "Onda quadrada astável ilustrativa"
        }
      >
        <path className="cv-grid" d="M35 42H445 M35 90H445 M35 137H445" />
        {label(22, 46, "H")}
        {label(22, 141, "L")}
        <path
          d={path}
          fill="none"
          stroke="var(--accent, #28b8c9)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          className="cv-cursor"
          d="M35 25V150"
          stroke="#d49b38"
          strokeWidth="2"
        />
        {label(240, 168, "Tempo ilustrativo")}
      </svg>
    </div>
  );
}
