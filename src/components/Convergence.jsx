const fmt = (x) => Math.round(x).toLocaleString("ja-JP");
export default function Convergence({ series, names }) {
  const last = series.at(-1),
    values = series.flatMap((p) => p.means);
  const low = Math.min(-100, ...values),
    high = Math.max(100, ...values);
  const y = (v) => 14 + (112 * (high - v)) / (high - low);
  const x = (n) => 51 + (245 * (n - 1)) / Math.max(1, last.n - 1);
  return (
    <figure className="convergence">
      <figcaption>平均収支の推移（点）</figcaption>
      <svg
        viewBox="0 0 308 154"
        role="img"
        aria-label={names
          .map((name, i) => name + " " + fmt(last.means[i]) + "点")
          .join("、")}
      >
        {[high, 0, low].map((v) => (
          <g key={v}>
            <line
              x1="51"
              x2="296"
              y1={y(v)}
              y2={y(v)}
              stroke="currentColor"
              opacity={v === 0 ? 0.5 : 0.15}
            />
            {(v !== 0 || (y(0) > 29 && y(0) < 111)) && (
              <text x="46" y={y(v) + 4} textAnchor="end">
                {fmt(v)}
              </text>
            )}
          </g>
        ))}
        {names.map((name, i) => (
          <g key={i} className={"line" + i}>
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray={["none", "6 3", "2 2"][i]}
              points={series.map((p) => x(p.n) + "," + y(p.means[i])).join(" ")}
            />
            <circle
              cx={x(last.n)}
              cy={y(last.means[i])}
              fill="currentColor"
              r="3"
            />
          </g>
        ))}
        <text x="51" y="146">
          1
        </text>
        <text x="296" y="146" textAnchor="end">
          {last.n}組
        </text>
      </svg>
      <div>
        {names.map((n, i) => (
          <span key={i} className={"line" + i}>
            {["━", "┅", "⋯"][i]} {n}
          </span>
        ))}
      </div>
    </figure>
  );
}
