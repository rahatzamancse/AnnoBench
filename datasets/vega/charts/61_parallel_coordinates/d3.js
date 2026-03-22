const width = 700;
const height = 400;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2 + 30)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding + 10})`);

(async () => {
  let cars = await d3.json("../../data/cars.json");
  cars = cars.filter(d => d.Horsepower && d.Miles_per_Gallon);
  cars.forEach(d => {
    if (d.Year && typeof d.Year === "string") {
      d.Year = new Date(d.Year).getFullYear();
    }
  });

  const fields = ["Cylinders", "Displacement", "Weight_in_lbs", "Horsepower", "Acceleration", "Miles_per_Gallon", "Year"];

  const xScale = d3.scalePoint()
    .domain(fields)
    .range([0, width]);

  const yScales = {};
  fields.forEach(f => {
    yScales[f] = d3.scaleLinear()
      .domain(d3.extent(cars, d => +d[f])).nice()
      .range([height, 0]);
  });

  cars.forEach(d => {
    const points = fields.map(f => [xScale(f), yScales[f](+d[f])]);
    g.append("path")
      .datum(points)
      .attr("d", d3.line())
      .attr("fill", "none")
      .attr("stroke", "steelblue")
      .attr("stroke-width", 1.01)
      .attr("stroke-opacity", 0.3);
  });

  fields.forEach(f => {
    const axisG = g.append("g")
      .attr("transform", `translate(${xScale(f)},0)`);
    axisG.call(d3.axisLeft(yScales[f]).ticks(5).tickFormat(f === "Year" ? d3.format("d") : null));
    axisG.append("text")
      .attr("x", -2)
      .attr("y", height + 20)
      .attr("text-anchor", "end")
      .attr("fill", "black")
      .attr("font-size", 11)
      .text(f);
  });
})();
