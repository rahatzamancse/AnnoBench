const panelWidth = 250;
const panelHeight = 250;
const panelGap = 10;
const margin = { top: 35, right: 80, bottom: 45, left: 55 };

const svg = d3.select("body").append("svg")
  .attr("width", 3 * panelWidth + 2 * panelGap + margin.left + margin.right)
  .attr("height", panelHeight + margin.top + margin.bottom)
  .style("background", "white");

(async () => {
  const rawData = await d3.json("../../data/cars.json");
  const data = rawData.filter(d => d.Acceleration != null && d.Miles_per_Gallon != null);

  const origins = [...new Set(data.map(d => d.Origin))].sort();

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Acceleration)]).nice()
    .range([0, panelWidth]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Miles_per_Gallon)]).nice()
    .range([panelHeight, 0]);

  svg.append("g")
    .attr("transform", `translate(${margin.left}, ${margin.top})`)
    .call(d3.axisLeft(y))
    .call(g => g.select(".domain").remove());

  svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(margin.top + panelHeight / 2))
    .attr("y", margin.left - 40)
    .attr("text-anchor", "middle")
    .attr("font-size", 11)
    .text("Miles per Gallon");

  origins.forEach((origin, i) => {
    const panelX = margin.left + i * (panelWidth + panelGap);
    const panelG = svg.append("g")
      .attr("transform", `translate(${panelX}, ${margin.top})`);

    panelG.append("text")
      .attr("x", panelWidth / 2).attr("y", -10)
      .attr("text-anchor", "middle").attr("font-size", 12)
      .text(origin);

    panelG.append("g")
      .attr("transform", `translate(0,${panelHeight})`)
      .call(d3.axisBottom(x).ticks(5).tickSizeOuter(0))
      .call(g => g.select(".domain").remove());

    panelG.append("text")
      .attr("x", panelWidth / 2).attr("y", panelHeight + 35)
      .attr("text-anchor", "middle").attr("font-size", 11)
      .text("Acceleration");

    panelG.append("clipPath")
      .attr("id", `panel-clip-${i}`)
      .append("rect")
      .attr("width", panelWidth)
      .attr("height", panelHeight);

    const subset = data.filter(d => d.Origin === origin);
    const contours = d3.contourDensity()
      .x(d => x(d.Acceleration))
      .y(d => y(d.Miles_per_Gallon))
      .size([panelWidth, panelHeight])
      .bandwidth(25)
      .thresholds(25)(subset);

    const maxVal = d3.max(contours, d => d.value) || 1;

    panelG.append("g")
      .attr("clip-path", `url(#panel-clip-${i})`)
      .selectAll("path")
      .data(contours)
      .join("path")
      .attr("d", d3.geoPath())
      .attr("fill", d => d3.interpolateViridis(d.value / maxVal))
      .attr("stroke", "none");
  });

  const legendHeight = panelHeight - 28;
  const legendX = margin.left + 3 * (panelWidth + panelGap) + 10;
  const legendG = svg.append("g")
    .attr("transform", `translate(${legendX}, ${margin.top + 14})`);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "density-grad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  for (let t = 0; t <= 1; t += 0.01) {
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", d3.interpolateViridis(t));
  }

  legendG.append("rect")
    .attr("width", 15)
    .attr("height", legendHeight)
    .style("fill", "url(#density-grad)");

  legendG.append("text")
    .attr("x", 0).attr("y", -14)
    .attr("font-size", 10).text("Local Density");
  legendG.append("text")
    .attr("x", 0).attr("y", -3)
    .attr("font-size", 10).text("(Normalized)");
})();
