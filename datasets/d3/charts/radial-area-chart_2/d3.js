// Radial Area Chart (static) — D3.js
// Assumes D3 is loaded globally (e.g., <script src="https://d3js.org/d3.v7.min.js"></script>)
// Assumes the CSV is available at ./sfo-temperature.csv (adjust CSV_URL if needed).

(() => {
  const CSV_URL = "./sfo-temperature.csv";

  const width = 928;
  const height = width;
  const margin = 10;
  const innerRadius = width / 5;
  const outerRadius = width / 2 - margin;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [-width / 2, -height / 2, width, height])
    .attr("style", "width: 100%; height: auto; font: 10px sans-serif;")
    .attr("stroke-linejoin", "round")
    .attr("stroke-linecap", "round");

  // Simple unique id helper (replacement for Observable DOM.uid).
  const uid = (() => {
    let i = 0;
    return (prefix = "id") => `${prefix}-${++i}`;
  })();

  function parseRow(d) {
    // Expecting DATE, TAVG, TMIN, TMAX like NOAA daily summaries.
    // DATE can be YYYY-MM-DD or similar; parse as UTC.
    const date = d3.utcParse("%Y-%m-%d")(d.DATE) || new Date(d.DATE);

    // Some datasets use empty strings; coerce to numbers or NaN.
    const TAVG = d.TAVG === "" || d.TAVG == null ? NaN : +d.TAVG;
    const TMIN = d.TMIN === "" || d.TMIN == null ? NaN : +d.TMIN;
    const TMAX = d.TMAX === "" || d.TMAX == null ? NaN : +d.TMAX;

    return { DATE: date, TAVG, TMIN, TMAX };
  }

  async function loadData() {
    const rows = await d3.csv(CSV_URL, parseRow);

    // Group by day-of-year (using year 2000 as canonical) then summarize.
    const grouped = d3.groups(rows, ({ DATE }) =>
      new Date(Date.UTC(2000, DATE.getUTCMonth(), DATE.getUTCDate()))
    );

    grouped.sort(([a], [b]) => d3.ascending(a, b));

    return grouped.map(([date, v]) => ({
      date,
      avg: d3.mean(v, (d) => d.TAVG || NaN),
      min: d3.mean(v, (d) => d.TMIN || NaN),
      max: d3.mean(v, (d) => d.TMAX || NaN),
      minmin: d3.min(v, (d) => d.TMIN || NaN),
      maxmax: d3.max(v, (d) => d.TMAX || NaN),
    }));
  }

  function render(data) {
    const x = d3
      .scaleUtc()
      .domain([new Date("2000-01-01"), new Date("2001-01-01") - 1])
      .range([0, 2 * Math.PI]);

    const y = d3
      .scaleRadial()
      .domain([d3.min(data, (d) => d.minmin), d3.max(data, (d) => d.maxmax)])
      .range([innerRadius, outerRadius]);

    const line = d3
      .lineRadial()
      .curve(d3.curveLinearClosed)
      .angle((d) => x(d.date));

    const area = d3
      .areaRadial()
      .curve(d3.curveLinearClosed)
      .angle((d) => x(d.date));

    // Extremes band
    svg
      .append("path")
      .attr("fill", "lightsteelblue")
      .attr("fill-opacity", 0.2)
      .attr(
        "d",
        area
          .innerRadius((d) => y(d.minmin))
          .outerRadius((d) => y(d.maxmax))(data)
      );

    // Average daily range band
    svg
      .append("path")
      .attr("fill", "steelblue")
      .attr("fill-opacity", 0.2)
      .attr(
        "d",
        area
          .innerRadius((d) => y(d.min))
          .outerRadius((d) => y(d.max))(data)
      );

    // Avg line
    svg
      .append("path")
      .attr("fill", "none")
      .attr("stroke", "steelblue")
      .attr("stroke-width", 1.5)
      .attr("d", line.radius((d) => y(d.avg))(data));

    // Month spokes + month labels along inner arc
    const months = x.ticks(d3.utcMonth.every(1));

    const monthG = svg.append("g").selectAll("g").data(months).join("g");

    monthG
      .append("path")
      .attr("stroke", "#000")
      .attr("stroke-opacity", 0.2)
      .attr("d", (d) => {
        const [x1, y1] = d3.pointRadial(x(d), innerRadius);
        const [x2, y2] = d3.pointRadial(x(d), outerRadius);
        return `M${x1},${y1}L${x2},${y2}`;
      });

    // Invisible arcs for month labels
    monthG
      .append("path")
      .attr("id", (_, i) => uid(`month-arc-${i}`))
      .datum((d) => [d, d3.utcMonth.offset(d, 1)])
      .attr("fill", "none")
      .attr("d", ([a, b], i, nodes) => {
        const r = innerRadius;
        const [sx, sy] = d3.pointRadial(x(a), r);
        const [ex, ey] = d3.pointRadial(x(b), r);
        // large-arc-flag always 0 for month segments; sweep 1
        return `M${sx},${sy}A${r},${r} 0,0,1 ${ex},${ey}`;
      });

    monthG
      .append("text")
      .append("textPath")
      .attr("startOffset", 6)
      .attr("href", function () {
        // Same index as the arc we just appended in this group
        const arc = d3.select(this.parentNode.parentNode).select("path[id]").node();
        return `#${arc.id}`;
      })
      // Backward compatibility for older browsers/SVG2 nuances:
      .attr("xlink:href", function () {
        const arc = d3.select(this.parentNode.parentNode).select("path[id]").node();
        return `#${arc.id}`;
      })
      .text((d) => d3.utcFormat("%B")(d));

    // Radial ticks (temperature circles + labels top/bottom)
    const yTicks = y.ticks(5).reverse();

    const rG = svg
      .append("g")
      .attr("text-anchor", "middle")
      .selectAll("g")
      .data(yTicks)
      .join("g");

    rG
      .append("circle")
      .attr("fill", "none")
      .attr("stroke", "currentColor")
      .attr("stroke-opacity", 0.2)
      .attr("r", (d) => y(d));

    rG
      .append("text")
      .attr("y", (d) => -y(d))
      .attr("dy", "0.35em")
      .attr("stroke", "#fff")
      .attr("stroke-width", 5)
      .attr("fill", "currentColor")
      .attr("paint-order", "stroke")
      .text((d, i) => `${d.toFixed(0)}${i ? "" : "°F"}`)
      .clone(true)
      .attr("y", (d) => y(d));
  }

  (async function main() {
    try {
      const data = await loadData();
      render(data);
    } catch (err) {
      console.error("Failed to load/render radial area chart:", err);

      // Simple in-SVG error message for convenience.
      svg
        .append("text")
        .attr("text-anchor", "middle")
        .attr("fill", "crimson")
        .style("font", "12px sans-serif")
        .text("Error: could not load sfo-temperature.csv (check CSV_URL/path).");
    }
  })();

  // :contentReference[oaicite:0]{index=0} :contentReference[oaicite:1]{index=1}
})();
