// Diverging Bar Chart (static) — D3.js
// Assumptions:
// - Your HTML already loads D3 (v6+ recommended).
// - The data file "state-population-2010-2019.tsv" is available next to the HTML (or adjust DATA_URL).

(async function () {
  const DATA_URL = "state-population-2010-2019.tsv";

  // Static default (replaces Observable radio input)
  const metric = "absolute"; // "absolute" | "relative"

  // Chart dimensions
  const width = 928;
  const barHeight = 25;
  const marginTop = 30;
  const marginRight = 60;
  const marginBottom = 10;
  const marginLeft = 60;

  // Load data
  let states;
  try {
    states = await d3.tsv(DATA_URL, d3.autoType);
  } catch (err) {
    console.error("Failed to load TSV:", DATA_URL, err);
    d3.select("body")
      .append("pre")
      .style("font", "12px/1.4 sans-serif")
      .style("color", "crimson")
      .text(`Failed to load "${DATA_URL}".\nMake sure it's next to your HTML (or update DATA_URL).`);
    return;
  }

  // Prepare data
  const data = d3
    .sort(states, (d) => d[2019] - d[2010])
    .map((d) => {
      const delta = d[2019] - d[2010];
      return {
        ...d,
        value: metric === "absolute" ? delta : delta / d[2010]
      };
    });

  const height = Math.ceil((data.length + 0.1) * barHeight) + marginTop + marginBottom;

  // Scales
  const extent = d3.extent(data, (d) => d.value);
  const x = d3
    .scaleLinear()
    .domain([Math.min(extent[0], 0), Math.max(extent[1], 0)])
    .rangeRound([marginLeft, width - marginRight]);

  const y = d3
    .scaleBand()
    .domain(data.map((d) => d.State))
    .rangeRound([marginTop, height - marginBottom])
    .padding(0.1);

  // Formatting
  const format = d3.format(metric === "absolute" ? "+,d" : "+.1%");
  const tickFormat =
    metric === "absolute" ? d3.formatPrefix("+.1", 1e6) : d3.format("+.0%");

  // SVG
  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("style", "max-width: 100%; height: auto; font: 10px sans-serif;");

  // Bars
  svg
    .append("g")
    .selectAll("rect")
    .data(data)
    .join("rect")
    .attr("fill", (d) => d3.schemeRdBu[3][d.value > 0 ? 2 : 0])
    .attr("x", (d) => x(Math.min(d.value, 0)))
    .attr("y", (d) => y(d.State))
    .attr("width", (d) => Math.abs(x(d.value) - x(0)))
    .attr("height", y.bandwidth());

  // Value labels
  svg
    .append("g")
    .attr("font-family", "sans-serif")
    .attr("font-size", 10)
    .selectAll("text")
    .data(data)
    .join("text")
    .attr("text-anchor", (d) => (d.value < 0 ? "end" : "start"))
    .attr("x", (d) => x(d.value) + Math.sign(d.value) * 4)
    .attr("y", (d) => y(d.State) + y.bandwidth() / 2)
    .attr("dy", "0.35em")
    .text((d) => format(d.value));

  // X axis (top) + gridlines
  const xAxis = (g) =>
    g
      .attr("transform", `translate(0,${marginTop})`)
      .call(d3.axisTop(x).ticks(width / 80).tickFormat(tickFormat))
      .call((g2) =>
        g2
          .selectAll(".tick line")
          .clone()
          .attr("y2", height - marginTop - marginBottom)
          .attr("stroke-opacity", 0.1)
      )
      .call((g2) => g2.select(".domain").remove());

  svg.append("g").call(xAxis);

  // Y axis at x = 0
  const yAxis = (g) =>
    g
      .attr("transform", `translate(${x(0)},0)`)
      .call(d3.axisLeft(y).tickSize(0).tickPadding(6))
      .call((g2) =>
        g2
          .selectAll(".tick text")
          // align negative labels to the right of the zero line
          .filter((_, i) => data[i].value < 0)
          .attr("text-anchor", "start")
          .attr("x", 6)
      );

  svg.append("g").call(yAxis);
})();
