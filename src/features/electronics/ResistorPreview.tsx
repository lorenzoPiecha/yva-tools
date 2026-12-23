import { useId } from "react";

const colors: Record<string, string> = {
  Preto: "#171717",
  Marrom: "#794629",
  Vermelho: "#c92728",
  Laranja: "#ee7722",
  Amarelo: "#f2cc27",
  Verde: "#238342",
  Azul: "#2867c7",
  Violeta: "#8549a9",
  Cinza: "#858585",
  Branco: "#f4f1e8",
  Ouro: "#c39a37",
  Prata: "#aeb6bf",
};

const positions: Record<number, number[]> = {
  4: [175, 219, 263, 396],
  5: [166, 206, 246, 286, 405],
  6: [161, 199, 237, 275, 365, 407],
};

export function ResistorPreview({ bands }: { bands: string[] }) {
  const id = useId().replace(/:/g, "");
  const shape =
    "M 116 69 C 116 54 129 43 146 43 L 167 43 C 179 43 185 51 194 51 L 385 51 C 395 51 401 43 413 43 L 434 43 C 451 43 464 54 464 69 L 464 101 C 464 116 451 127 434 127 L 413 127 C 401 127 395 119 385 119 L 194 119 C 185 119 179 127 167 127 L 146 127 C 129 127 116 116 116 101 Z";
  return (
    <figure className="resistor-preview">
      <svg
        viewBox="0 0 580 170"
        role="img"
        aria-label={`Resistor com ${bands.length} faixas: ${bands.join(", ")}`}
      >
        <defs>
          <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a97843" />
            <stop offset="0.19" stopColor="#e1b47c" />
            <stop offset="0.4" stopColor="#f4d29b" />
            <stop offset="0.72" stopColor="#d2a068" />
            <stop offset="1" stopColor="#956334" />
          </linearGradient>
          <linearGradient id={`${id}-wire`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#727b83" />
            <stop offset="0.45" stopColor="#eef1f3" />
            <stop offset="1" stopColor="#65717b" />
          </linearGradient>
          <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.24" />
            <stop offset="0.3" stopColor="#fff" stopOpacity="0.16" />
            <stop offset="0.65" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.28" />
          </linearGradient>
          <clipPath id={`${id}-clip`}>
            <path d={shape} />
          </clipPath>
        </defs>
        <rect
          x="12"
          y="81"
          width="556"
          height="8"
          rx="4"
          fill={`url(#${id}-wire)`}
        />
        <path
          d={shape}
          fill={`url(#${id}-body)`}
          stroke="#855d36"
          strokeWidth="1.5"
        />
        <g clipPath={`url(#${id}-clip)`}>
          {bands.map((color, index) => (
            <g key={index}>
              <rect
                x={positions[bands.length]![index]!}
                y="40"
                width="17"
                height="90"
                fill={colors[color] ?? "#888"}
              />
              {(color === "Ouro" || color === "Prata") && (
                <rect
                  x={positions[bands.length]![index]!}
                  y="40"
                  width="17"
                  height="90"
                  fill={`url(#${id}-shade)`}
                />
              )}
            </g>
          ))}
          <path d={shape} fill={`url(#${id}-shade)`} pointerEvents="none" />
        </g>
      </svg>
      <figcaption>{bands.join(" · ")}</figcaption>
    </figure>
  );
}
