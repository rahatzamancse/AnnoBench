const width = 500;
const height = 400;
const padding = 5;
const margin = { top: 10, right: 90, bottom: 45, left: 55 };

const vegaCategory = ["#4c78a8","#f58518","#e45756","#72b7b2","#54a24b","#eeca3b","#b279a2","#ff9da6","#9d755d","#bab0ac"];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

svg.append("defs").append("clipPath")
  .attr("id", "contour-clip")
  .append("rect")
  .attr("width", width)
  .attr("height", height);

(async () => {
  const rawData = await d3.json("../../data/cars.json");
  const data = rawData.filter(d => d.Horsepower != null && d.Miles_per_Gallon != null);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Horsepower)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Miles_per_Gallon)]).nice()
    .range([height, 0]);

  const origins = [...new Set(data.map(d => d.Origin))].sort((a, b) => b.localeCompare(a));
  const color = d3.scaleOrdinal().domain(origins).range(vegaCategory);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").clone()
      .attr("y2", -height).attr("stroke-opacity", 0.1));

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").clone()
      .attr("x2", width).attr("stroke-opacity", 0.1));

  g.append("text").attr("x", width / 2).attr("y", height + 35)
    .attr("text-anchor", "middle").attr("font-size", 11).text("Horsepower");
  g.append("text").attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("text-anchor", "middle").attr("font-size", 11).text("Miles_per_Gallon");

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.Horsepower))
    .attr("cy", d => y(d.Miles_per_Gallon))
    .attr("r", 1)
    .attr("fill", "#ccc");

  const contourGroup = g.append("g").attr("clip-path", "url(#contour-clip)");

  origins.forEach(origin => {
    const subset = data.filter(d => d.Origin === origin);
    const contours = d3.contourDensity()
      .x(d => x(d.Horsepower))
      .y(d => y(d.Miles_per_Gallon))
      .size([width, height])
      .thresholds(3)(subset);

    contourGroup.selectAll(null)
      .data(contours)
      .join("path")
      .attr("d", d3.geoPath())
      .attr("fill", "none")
      .attr("stroke", color(origin))
      .attr("stroke-width", 1)
      .attr("stroke-opacity", 1);
  });

  const legend = g.append("g").attr("transform", `translate(${width + 15}, 10)`);
  origins.forEach((origin, i) => {
    const lg = legend.append("g").attr("transform", `translate(0, ${i * 20})`);
    lg.append("line").attr("x1", 0).attr("x2", 16).attr("stroke", color(origin)).attr("stroke-width", 1.5);
    lg.append("text").attr("x", 20).attr("y", 4).attr("font-size", 11).text(origin);
  });
})();
