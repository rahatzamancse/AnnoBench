// Radial stacked bar chart (sorted) — static D3.js version
// Assumes:
// 1) D3 v7+ is loaded globally as `d3`
// 2) data-2.csv is available relative to the HTML file (or adjust the path below)

(async function () {
  const width = 928;
  const height = width;
  const innerRadius = 180;
  const outerRadius = Math.min(width, height) * 0.67;

  // ---- Load & reshape data (matches Observable's _data) ----
  const csvPath = "data-2.csv";
  const raw = await d3.csv(csvPath, d3.autoType);

  // Expect a "State" column + age columns
  const columns = raw.columns || Object.keys(raw[0] || {});
  const ageColumns = columns.filter((c) => c !== "State");

  const data = ageColumns.flatMap((age) =>
    raw.map((d) => ({
      state: d.State,
      age,
      population: +d[age]
    }))
  );

  // Distinct ages in input order
  const ages = Array.from(new Set(data.map((d) => d.age)));

  // ---- Build scales ----
  const states = d3.groupSort(
    data,
    (D) => -d3.sum(D, (d) => d.population),
    (d) => d.state
  );

  const x = d3
    .scaleBand()
    .domain(states)
    .range([0, 2 * Math.PI])
    .align(0);

  const indexed = d3.index(data, (d) => d.state, (d) => d.age);

  const series = d3
    .stack()
    .keys(ages)
    .value(([, D], key) => {
      const row = D.get(key);
      return row ? row.population : 0;
    })(indexed);

  const y = d3
    .scaleRadial()
    .domain([0, d3.max(series, (s) => d3.max(s, (d) => d[1]))])
    .range([innerRadius, outerRadius]);

  const spectral =
    (d3.schemeSpectral && d3.schemeSpectral[series.length]) ||
    d3.quantize(d3.interpolateSpectral, series.length);

  const color = d3
    .scaleOrdinal()
    .domain(series.map((s) => s.key))
    .range(spectral)
    .unknown("#ccc");

  // ---- Arc generator ----
  const arc = d3
    .arc()
    .innerRadius((d) => y(d[0]))
    .outerRadius((d) => y(d[1]))
    .startAngle((d) => x(d.data[0]))
    .endAngle((d) => x(d.data[0]) + x.bandwidth())
    .padAngle(1.5 / innerRadius)
    .padRadius(innerRadius);

  // ---- SVG ----
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [-width / 2, -height * 0.69, width, height])
    .attr("style", "width: 100%; height: auto; font: 10px sans-serif;");

  // ---- Stacked arcs (no tooltip/title to keep it fully static) ----
  svg
    .append("g")
    .selectAll("g")
    .data(series)
    .join("g")
    .attr("fill", (d) => color(d.key))
    .selectAll("path")
    .data((S) => S.map((d) => ((d.key = S.key), d)))
    .join("path")
    .attr("d", arc);

  // ---- X axis (state labels) ----
  svg
    .append("g")
    .attr("text-anchor", "middle")
    .selectAll("g")
    .data(x.domain())
    .join("g")
    .attr(
      "transform",
      (d) => `
        rotate(${((x(d) + x.bandwidth() / 2) * 180) / Math.PI - 90})
        translate(${innerRadius},0)
      `
    )
    .call((g) =>
      g
        .append("line")
        .attr("x2", -5)
        .attr("stroke", "#000")
    )
    .call((g) =>
      g
        .append("text")
        .attr("transform", (d) =>
          (x(d) + x.bandwidth() / 2 + Math.PI / 2) % (2 * Math.PI) < Math.PI
            ? "rotate(90)translate(0,16)"
            : "rotate(-90)translate(0,-9)"
        )
        .text((d) => d)
    );

  // ---- Y axis (radial ticks) ----
  const yTicks = y.ticks(10);
  const yTickMax = yTicks[yTicks.length - 1];

  const yAxis = svg.append("g").attr("text-anchor", "end");

  yAxis
    .append("text")
    .attr("x", -6)
    .attr("y", -y(yTickMax))
    .attr("dy", "-1em")
    .text("Population");

  yAxis
    .selectAll("g")
    .data(yTicks.slice(1))
    .join("g")
    .attr("fill", "none")
    .each(function (d) {
      const g = d3.select(this);

      g.append("circle")
        .attr("stroke", "#000")
        .attr("stroke-opacity", 0.5)
        .attr("r", y(d));

      g.append("text")
        .attr("x", -6)
        .attr("y", -y(d))
        .attr("dy", "0.35em")
        .attr("paint-order", "stroke")
        .attr("stroke", "#fff")
        .attr("fill", "#000")
        .attr("stroke-width", 5)
        .text(y.tickFormat(5, "s")(d));
    });

  // ---- Color legend ----
  svg
    .append("g")
    .selectAll("g")
    .data(color.domain())
    .join("g")
    .attr(
      "transform",
      (d, i, nodes) =>
        `translate(-40,${(nodes.length / 2 - i - 1) * 20})`
    )
    .each(function (d) {
      const g = d3.select(this);

      g.append("rect")
        .attr("width", 18)
        .attr("height", 18)
        .attr("fill", color(d));

      g.append("text")
        .attr("x", 24)
        .attr("y", 9)
        .attr("dy", "0.35em")
        .text(d);
    });
})().catch((err) => {
  console.error(err);
});
