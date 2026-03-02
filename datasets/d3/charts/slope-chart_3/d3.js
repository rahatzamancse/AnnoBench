// Slope chart (static) — Observable → plain D3.js
// Assumes the hosting HTML already loads d3 v7+ (global `d3`) and this script.
// Also assumes the CSV file is reachable at: ./government-receipts-of-gdp.csv

(async function () {
  const width = 928;
  const height = 600;
  const marginTop = 40;
  const marginRight = 50;
  const marginBottom = 10;
  const marginLeft = 50;
  const padding = 3;

  const year0 = 1970;
  const year1 = 1979;

  // --- helpers ---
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

  // --- load data ---
  // Expecting columns: country, 1970, 1979 (and possibly others)
  const data = await d3.csv("./government-receipts-of-gdp.csv", (d) => {
    const out = { country: d.country ?? d.Country ?? d.name ?? d.Name ?? "" };
    for (const k of Object.keys(d)) {
      if (k === "country" || k === "Country" || k === "name" || k === "Name") continue;
      const nk = +k;
      if (Number.isFinite(nk)) {
        const v = d[k];
        out[nk] = v == null || v === "" ? NaN : +v;
      }
    }
    out[year0] = +out[year0];
    out[year1] = +out[year1];
    return out;
  });

  const filtered = data.filter(
    (d) => d.country && Number.isFinite(d[year0]) && Number.isFinite(d[year1])
  );

  // --- scales ---
  const x = d3
    .scalePoint()
    .domain([0, 1])
    .range([marginLeft, width - marginRight])
    .padding(0.5);

  const y = d3
    .scaleLinear()
    .domain(d3.extent(filtered.flatMap((d) => [d[year0], d[year1]])))
    .nice()
    .range([height - marginBottom, marginTop]);

  const line = d3
    .line()
    .x((d, i) => x(i))
    .y((d) => y(d));

  const formatNumber = y.tickFormat(100);

  // --- svg ---
  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", [0, 0, width, height])
    .style("max-width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  // x "axis" labels for the two years (matching Observable)
  svg
    .append("g")
    .attr("text-anchor", "middle")
    .selectAll("g")
    .data([0, 1])
    .join("g")
    .attr("transform", (i) => `translate(${x(i)},20)`)
    .call((g) => g.append("text").text((i) => (i ? year1 : year0)))
    .call((g) =>
      g
        .append("line")
        .attr("y1", 3)
        .attr("y2", 9)
        .attr("stroke", "currentColor")
    );

  // lines for each country
  svg
    .append("g")
    .attr("fill", "none")
    .attr("stroke", "currentColor")
    .selectAll("path")
    .data(filtered)
    .join("path")
    .attr("d", (d) => line([d[year0], d[year1]]));

  // labels (dodged) for each year
  const labelGroups = svg
    .append("g")
    .selectAll("g")
    .data([0, 1])
    .join("g")
    .attr("transform", (i) => `translate(${x(i) + (i ? padding : -padding)},0)`)
    .attr("text-anchor", (i) => (i ? "start" : "end"));

  labelGroups
    .selectAll("text")
    .data((i) => {
      const texts = filtered.map((d) =>
        i
          ? `${formatNumber(d[year1])} ${d.country}`
          : `${d.country} ${formatNumber(d[year0])}`
      );
      const ys = dodge(filtered.map((d) => y(d[i ? year1 : year0])));
      return d3.zip(texts, ys);
    })
    .join("text")
    .attr("y", ([, yy]) => yy)
    .attr("dy", "0.35em")
    .text(([t]) => t);
})();
