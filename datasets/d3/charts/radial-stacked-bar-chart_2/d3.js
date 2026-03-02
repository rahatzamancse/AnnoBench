// Radial Stacked Bar Chart (static)
// Requires D3 v7+ loaded globally as `d3`
// Expects `data-2.csv` to be available next to your HTML (or adjust DATA_URL below).

(async function () {
  const DATA_URL = "data-2.csv";

  const width = 928;
  const height = width;
  const innerRadius = 180;
  const outerRadius = Math.min(width, height) / 2;

  const raw = await d3.csv(DATA_URL, d3.autoType);

  // Observable's transform:
  // data.columns.slice(1).flatMap((age) => data.map((d) => ({state: d.State, age, population: d[age]})));
  const ageColumns = raw.columns.slice(1);
  const data = ageColumns.flatMap((age) =>
    raw.map((d) => ({
      state: d.State,
      age,
      population: d[age],
    }))
  );

  // Stack the data into series by age
  const series = d3
    .stack()
    .keys(d3.union(data.map((d) => d.age))) // distinct series keys, in input order
    .value(([, D], key) => D.get(key).population)(
    d3.index(data, (d) => d.state, (d) => d.age) // group by stack then series key
  );

  // An angular x-scale
  const x = d3
    .scaleBand()
    .domain(data.map((d) => d.state))
    .range([0, 2 * Math.PI])
    .align(0);

  // A radial y-scale maintains area proportionality of radial bars
  const y = d3
    .scaleRadial()
    .domain([0, d3.max(series, (s) => d3.max(s, (d) => d[1]))])
    .range([innerRadius, outerRadius]);

  const keys = series.map((d) => d.key);

  const color = d3
    .scaleOrdinal()
    .domain(keys)
    .range(d3.quantize(d3.interpolateSpectral, keys.length))
    .unknown("#ccc");

  const formatValue = (v) => (Number.isFinite(v) ? v.toLocaleString("en") : "N/A");

  const arc = d3
    .arc()
    .innerRadius((d) => y(d[0]))
    .outerRadius((d) => y(d[1]))
    .startAngle((d) => x(d.data[0]))
    .endAngle((d) => x(d.data[0]) + x.bandwidth())
    .padAngle(1.5 / innerRadius)
    .padRadius(innerRadius);

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [-width / 2, -height / 2, width, height])
    .style("width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  // A group for each series, and a path for each element in the series
  svg
    .append("g")
    .selectAll("g")
    .data(series)
    .join("g")
    .attr("fill", (d) => color(d.key))
    .selectAll("path")
    .data((D) => D.map((d) => ((d.key = D.key), d)))
    .join("path")
    .attr("d", arc)
    .append("title")
    .text((d) => {
      const state = d.data[0];
      const age = d.key;
      const pop = d.data[1].get(age).population;
      return `${state} ${age}\n${formatValue(pop)}`;
    });

  // x axis
  const xAxis = svg.append("g").attr("text-anchor", "middle");

  xAxis
    .selectAll("g")
    .data(x.domain())
    .join("g")
    .attr("transform", (d) => {
      const a = (x(d) + x.bandwidth() / 2) * (180 / Math.PI) - 90;
      return `rotate(${a}) translate(${innerRadius},0)`;
    })
    .call((g) =>
      g
        .append("line")
        .attr("x2", -5)
        .attr("stroke", "#000")
    )
    .call((g) =>
      g
        .append("text")
        .attr("transform", (d) => {
          const angle = (x(d) + x.bandwidth() / 2 + Math.PI / 2) % (2 * Math.PI);
          return angle < Math.PI ? "rotate(90)translate(0,16)" : "rotate(-90)translate(0,-9)";
        })
        .text((d) => d)
    );

  // y axis
  const yAxis = svg.append("g").attr("text-anchor", "middle");

  const yTicks = y.ticks(5);
  yAxis
    .append("text")
    .attr("y", -y(yTicks[yTicks.length - 1]))
    .attr("dy", "-1em")
    .text("Population");

  const yGrid = yAxis
    .selectAll("g")
    .data(yTicks.slice(1))
    .join("g")
    .attr("fill", "none");

  yGrid
    .append("circle")
    .attr("stroke", "#000")
    .attr("stroke-opacity", 0.5)
    .attr("r", (d) => y(d));

  const yLabel = yGrid
    .append("text")
    .attr("y", (d) => -y(d))
    .attr("dy", "0.35em")
    .attr("stroke", "#fff")
    .attr("stroke-width", 5)
    .text(y.tickFormat(5, "s"));

  yLabel.clone(true).attr("fill", "#000").attr("stroke", "none");

  // color legend
  const legend = svg.append("g");

  legend
    .selectAll("g")
    .data(color.domain())
    .join("g")
    .attr("transform", (d, i, nodes) => `translate(-40,${(nodes.length / 2 - i - 1) * 20})`)
    .call((g) =>
      g
        .append("rect")
        .attr("width", 18)
        .attr("height", 18)
        .attr("fill", color)
    )
    .call((g) =>
      g
        .append("text")
        .attr("x", 24)
        .attr("y", 9)
        .attr("dy", "0.35em")
        .text((d) => d)
    );
})();
