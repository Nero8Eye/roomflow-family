/* SVG charts: a generic line chart with percentile bands and a progress ring. */

// Sibling modules are loaded with the same version query as this one so that a new release never mixes cached old files.
const query = new URL(import.meta.url).search;

const { s } = await import(`./dom.js${query}`);
const { formatNumber, linearScale, niceTicks } = await import(`./model.js${query}`);

const W = 640;
const H = 300;
const PAD = { left: 48, right: 16, top: 14, bottom: 40 };

/**
 * Line chart.
 *
 * options:
 *  - xDomain [min, max], xTicks [{value, label}], xTitle
 *  - yDomain [min, max] (optional; derived from all data otherwise), yTitle, language
 *  - lines: [{ points: [{x, y}], className, label }] reference curves without markers
 *  - series: [{ points: [{x, y, title, percentile}], color }] measured data with markers
 *  - bands: [{ upper: [{x, y}], lower: [{x, y}], className }] filled areas between two curves
 *  - vlines: [{ x, label, className }]
 *  - xBands: [{ from, to, label, className }] shaded x ranges
 *  - onPoint(point): makes the markers clickable
 */
export function lineChart(options) {
  const {
    xDomain,
    xTicks = [],
    xTitle = "",
    yTitle = "",
    lines = [],
    series = [],
    bands = [],
    vlines = [],
    xBands = [],
    language = "en",
    onPoint,
  } = options;

  const values = [];
  for (const line of lines) for (const p of line.points) values.push(p.y);
  for (const item of series) for (const p of item.points) values.push(p.y);
  for (const band of bands) for (const p of [...band.upper, ...band.lower]) values.push(p.y);
  let yMin = options.yDomain ? options.yDomain[0] : Math.min(...values);
  let yMax = options.yDomain ? options.yDomain[1] : Math.max(...values);
  if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) {
    yMin = 0;
    yMax = 1;
  } else if (!options.yDomain) {
    // Keep markers at the extremes clear of the plot edges.
    const margin = (yMax - yMin) * 0.08 || Math.abs(yMax) * 0.05 || 1;
    yMin = yMin >= 0 ? Math.max(0, yMin - margin) : yMin - margin;
    yMax += margin;
  }
  const y = niceTicks(yMin, yMax, 5);

  const x = linearScale(xDomain[0], xDomain[1], PAD.left, W - PAD.right);
  const yScale = linearScale(y.min, y.max, H - PAD.bottom, PAD.top);
  const path = (points) => points.map((p, i) => `${i ? "L" : "M"}${x(p.x).toFixed(1)},${yScale(p.y).toFixed(1)}`).join(" ");

  const svg = s("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", preserveAspectRatio: "xMidYMid meet" });

  for (const band of xBands) {
    const left = x(Math.max(band.from, xDomain[0]));
    const right = x(Math.min(band.to, xDomain[1]));
    if (right <= left) continue;
    svg.append(s("rect", { class: band.className || "xband", x: left, y: PAD.top, width: right - left, height: H - PAD.bottom - PAD.top }));
    if (band.label) {
      svg.append(s("text", { class: "xband-label", x: (left + right) / 2, y: PAD.top + 12, "text-anchor": "middle" }, band.label));
    }
  }

  for (const tick of y.ticks) {
    const py = yScale(tick);
    svg.append(s("line", { class: "grid", x1: PAD.left, x2: W - PAD.right, y1: py, y2: py }));
    svg.append(s("text", { class: "tick", x: PAD.left - 6, y: py + 4, "text-anchor": "end" }, formatNumber(tick, language)));
  }
  for (const tick of xTicks) {
    const px = x(tick.value);
    svg.append(s("line", { class: "grid grid-x", x1: px, x2: px, y1: PAD.top, y2: H - PAD.bottom }));
    svg.append(s("text", { class: "tick", x: px, y: H - PAD.bottom + 16, "text-anchor": "middle" }, tick.label));
  }
  svg.append(s("line", { class: "axis", x1: PAD.left, x2: W - PAD.right, y1: H - PAD.bottom, y2: H - PAD.bottom }));
  if (xTitle) svg.append(s("text", { class: "axis-title", x: (PAD.left + W - PAD.right) / 2, y: H - 6, "text-anchor": "middle" }, xTitle));
  if (yTitle) svg.append(s("text", { class: "axis-title", x: 4, y: 10, "text-anchor": "start" }, yTitle));

  for (const band of bands) {
    const upper = band.upper.map((p) => `${x(p.x).toFixed(1)},${yScale(p.y).toFixed(1)}`);
    const lower = [...band.lower].reverse().map((p) => `${x(p.x).toFixed(1)},${yScale(p.y).toFixed(1)}`);
    svg.append(s("polygon", { class: band.className || "band", points: [...upper, ...lower].join(" ") }));
  }

  for (const line of lines) {
    svg.append(s("path", { class: line.className || "ref-line", d: path(line.points), fill: "none" }));
    if (line.label) {
      const last = line.points[line.points.length - 1];
      svg.append(s("text", { class: "line-label", x: x(last.x) - 2, y: yScale(last.y) - 3, "text-anchor": "end" }, line.label));
    }
  }

  for (const vline of vlines) {
    const px = x(vline.x);
    if (px < PAD.left || px > W - PAD.right) continue;
    svg.append(s("line", { class: vline.className || "vline", x1: px, x2: px, y1: PAD.top, y2: H - PAD.bottom }));
    if (vline.label) {
      svg.append(s("text", { class: "vline-label", x: px + 4, y: PAD.top + 24 }, vline.label));
    }
  }

  for (const item of series) {
    const color = item.color || "var(--rf-accent)";
    if (item.points.length > 1) {
      svg.append(s("path", { class: "data-line", d: path(item.points), fill: "none", stroke: color }));
    }
    for (const point of item.points) {
      const circle = s(
        "circle",
        {
          class: `data-point${onPoint ? " clickable" : ""}`,
          cx: x(point.x),
          cy: yScale(point.y),
          r: 4.5,
          fill: color,
          onClick: onPoint ? () => onPoint(point) : undefined,
        },
        s("title", {}, point.title || ""),
      );
      svg.append(circle);
    }
  }

  return svg;
}

/** Circular progress; `children` are SVG nodes drawn in its centre. */
export function ring({ fraction, size = 160, stroke = 12, color = "var(--rf-accent)" }, ...children) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(1, Math.max(0, fraction));
  return s(
    "svg",
    { class: "ring", viewBox: `0 0 ${size} ${size}`, role: "img" },
    s("circle", { class: "ring-track", cx: size / 2, cy: size / 2, r: radius, fill: "none", "stroke-width": stroke }),
    s("circle", {
      class: "ring-value",
      cx: size / 2,
      cy: size / 2,
      r: radius,
      fill: "none",
      "stroke-width": stroke,
      stroke: color,
      "stroke-linecap": "round",
      "stroke-dasharray": `${(circumference * clamped).toFixed(2)} ${circumference.toFixed(2)}`,
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
    }),
    ...children,
  );
}
