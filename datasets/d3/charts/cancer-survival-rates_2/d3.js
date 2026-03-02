// Cancer survival rates (static) — D3.js version
// Assumes the HTML loads D3 (v6/v7+) and this script, and that `cancer.csv` is available next to the HTML.

(() => {
  const width = 928;
  const height = 600;
  const marginTop = 40;
  const marginRight = 50;
  const marginBottom = 10;
  const marginLeft = 50;
  const padding = 3;

  // Lloyd-style 1D label dodger from the Observable notebook
  function dodge(positions, separation = 10, maxiter = 10, maxerror = 1e-1) {
    positions = Array.from(positions);
    const n = positions.length;
    if (!positions.every(Number.isFinite)) throw new Error("invalid position");
    if (!(n > 1)) return positions;

    const index = d3.range(n);
    for (let iter = 0; iter < maxiter; ++iter) {
      index.sort((i, j) => d3.ascending(positions[i], positions[j]));
      let error = 0;

      for (let i = 1; i < n; ++i) {
        let delta = positions[index[i]] - positions[index[i - 1]];
        if (delta < separation) {
          delta = (separation - delta) / 2;
          error = Math.max(error, delta);
          positions[index[i - 1]] -= delta;
          positions[index[i]] += delta;
        }
      }
      if (error < maxerror) break;
    }
    return positions;
  }

  // Best-effort ordering for "5 Year", "10 Year", "20 Year" etc.
  function stepSortKey(s) {
    const m = String(s).match(/[-+]?\d*\.?\d+/);
    if (m) return +m[0];
    return Number.POSITIVE_INFINITY;
  }

  d3.csv("cancer.csv", d3.autoType)
    .then((data) => {
      // Normalize fields if needed (some CSVs may use different cases)
      data.forEach((d) => {
        // Expect: d.name, d.year, d.survival
        d.name = d.name ?? d.Name ?? d.cancer ?? d.Cancer;
        d.year = String(d.year ?? d.Year ?? d.step ?? d.Step);
        d.survival = +(
          d.survival ??
          d.Survival ??
          d.rate ??
          d.Rate ??
          d.value ??
          d.Value
        );
      });

      // Prepare steps (x domain)
      const steps = Array.from(new Set(data.map((d) => d.year))).sort(
        (a, b) => d3.ascending(stepSortKey(a), stepSortKey(b)) || d3.ascending(a, b)
      );

      const x = d3
        .scalePoint()
        .domain(steps)
        .range([marginLeft, width - marginRight])
        .padding(0.5);

      const y = d3
        .scaleLinear()
        .domain(d3.extent(data, (d) => d.survival))
        .range([height - marginBottom, marginTop]);

      const line = d3
        .line()
        .x((d) => x(d.year))
        .y((d) => y(d.survival));

      // Similar spirit to Observable’s y.tickFormat(100); simple & stable.
      const formatNumber = d3.format(".0f");

      // Create SVG container (per your requirement)
      const svg = d3
        .select("body")
        .append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .style("max-width", "100%")
        .style("height", "auto")
        .style("font", "10px sans-serif");

      // X "axis" (custom)
      const xAxisG = svg
        .append("g")
        .attr("text-anchor", "middle");

      const stepG = xAxisG
        .selectAll("g")
        .data(steps)
        .join("g")
        .attr("transform", (d) => `translate(${x(d)},20)`);

      stepG.append("text").text((d) => d);

      stepG
        .append("line")
        .attr("y1", 3)
        .attr("y2", 9)
        .attr("stroke", "currentColor");

      // Lines (one per cancer name)
      const byName = d3.group(data, (d) => d.name);

      // Ensure each series is ordered by step
      const stepIndex = new Map(steps.map((s, i) => [s, i]));
      const series = Array.from(byName, ([name, values]) => {
        const v = values
          .slice()
          .sort((a, b) => d3.ascending(stepIndex.get(a.year), stepIndex.get(b.year)));
        return [name, v];
      });

      svg
        .append("g")
        .attr("fill", "none")
        .attr("stroke", "currentColor")
        .selectAll("path")
        .data(series)
        .join("path")
        .attr("d", ([, values]) => line(values));

      // Labels by year (with dodge)
      const byYear = d3.group(data, (d) => d.year);

      const yearGroups = svg
        .append("g")
        .selectAll("g")
        .data(Array.from(byYear, ([step, values]) => [step, values]))
        .join("g")
        .attr("transform", ([step]) => {
          const dx =
            step === "20 Year" ? padding : step === "5 Year" ? -padding : 0;
          return `translate(${x(step) + dx},0)`;
        })
        .attr("text-anchor", ([step]) =>
          step === "5 Year" ? "end" : step === "20 Year" ? "start" : "middle"
        );

      yearGroups.each(function ([step, values]) {
        // Sort for nicer dodging (top-to-bottom ordering is less jumpy)
        const sorted = values.slice().sort((a, b) => d3.ascending(a.survival, b.survival));

        const yTargets = sorted.map((d) => y(d.survival));
        const yDodged = dodge(yTargets);

        const labels = sorted.map((d) => {
          const v = formatNumber(d.survival);
          if (step === "20 Year") return `${v} ${d.name}`;
          if (step === "5 Year") return `${d.name} ${v}`;
          return `${v}`;
        });

        d3.select(this)
          .selectAll("text")
          .data(d3.zip(labels, yDodged))
          .join("text")
          .attr("y", ([, yy]) => yy)
          .attr("dy", "0.35em")
          .text(([t]) => t)
          .attr("fill", "currentColor")
          .attr("stroke", "white")
          .attr("stroke-width", 5)
          .attr("paint-order", "stroke");
      });
    })
    .catch((err) => {
      console.error("Failed to load or render cancer survival chart:", err);
      d3.select("body")
        .append("pre")
        .style("color", "crimson")
        .text(String(err));
    });
})();
