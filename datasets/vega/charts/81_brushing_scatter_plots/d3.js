const chartSize = 120;
const chartPad = 20;
const chartStep = chartSize + chartPad;
const fields = ["Beak Length (mm)", "Beak Depth (mm)", "Flipper Length (mm)", "Body Mass (g)"];
const totalSize = chartStep * 4;
const padding = 10;

const svg = d3.select("body").append("svg")
  .attr("width", totalSize + padding * 2 + 100)
  .attr("height", totalSize + padding * 2 + 40);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 50},${padding + 10})`);

(async () => {
  const raw = await d3.json("../../data/penguins.json");
  const penguins = raw.filter(d => d["Beak Length (mm)"] != null);

  const species = [...new Set(penguins.map(d => d.Species))];
  const color = d3.scaleOrdinal()
    .domain(species)
    .range(d3.schemeCategory10);

  const scales = {};
  fields.forEach(f => {
    const ext = d3.extent(penguins, d => d[f]);
    scales[f + "X"] = d3.scaleLinear().domain(ext).nice().range([0, chartSize]);
    scales[f + "Y"] = d3.scaleLinear().domain(ext).nice().range([chartSize, 0]);
  });

  fields.forEach((yf, yi) => {
    const yPos = (3 - yi) * chartStep;

    g.append("g")
      .attr("transform", `translate(-5,${yPos})`)
      .call(d3.axisLeft(scales[yf + "Y"]).ticks(5).tickSize(3))
      .call(g => g.select(".domain").remove());

    if (yi === fields.length - 1 || yi === 0) {
      g.append("text")
        .attr("transform", `rotate(-90)`)
        .attr("x", -(yPos + chartSize / 2))
        .attr("y", -40)
        .attr("text-anchor", "middle")
        .attr("font-size", "10px")
        .text(yf);
    }

    fields.forEach((xf, xi) => {
      const xPos = xi * chartStep;

      if (yi === 0) {
        g.append("g")
          .attr("transform", `translate(${xPos},${totalSize + 5})`)
          .call(d3.axisBottom(scales[xf + "X"]).ticks(5).tickSize(3))
          .call(g => g.select(".domain").remove());

        g.append("text")
          .attr("x", xPos + chartSize / 2)
          .attr("y", totalSize + 35)
          .attr("text-anchor", "middle")
          .attr("font-size", "10px")
          .text(xf);
      }

      const cell = g.append("g")
        .attr("transform", `translate(${xPos},${yPos})`);

      cell.append("rect")
        .attr("width", chartSize)
        .attr("height", chartSize)
        .attr("fill", "transparent")
        .attr("stroke", "#ddd");

      cell.selectAll("circle")
        .data(penguins)
        .join("circle")
        .attr("cx", d => scales[xf + "X"](d[xf]))
        .attr("cy", d => scales[yf + "Y"](d[yf]))
        .attr("r", Math.sqrt(36 / Math.PI))
        .attr("fill", d => color(d.Species))
        .attr("fill-opacity", 0.5);
    });
  });

  const legendG = svg.append("g")
    .attr("transform", `translate(${totalSize + padding + 60}, ${padding + 20})`);

  legendG.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Species");

  species.forEach((s, i) => {
    legendG.append("circle")
      .attr("cx", 8)
      .attr("cy", 20 + i * 20)
      .attr("r", 5)
      .attr("fill", color(s))
      .attr("fill-opacity", 0.5);

    legendG.append("text")
      .attr("x", 18)
      .attr("y", 20 + i * 20 + 4)
      .attr("font-size", "10px")
      .text(s);
  });
})();
