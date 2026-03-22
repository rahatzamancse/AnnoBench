const width = 450;
const height = 450;
const padding = 5;
const nullSize = 8;
const nullGap = nullSize + 10;
const xField = "Rotten Tomatoes Rating";
const yField = "IMDB Rating";

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 60)
  .attr("height", height + padding * 2 + 50);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 50},${padding + 10})`);

(async () => {
  const movies = await d3.json("../../data/movies.json");

  const valid = movies.filter(d => d[xField] != null && d[yField] != null);
  const nullY = movies.filter(d => d[xField] != null && d[yField] == null);
  const nullX = movies.filter(d => d[xField] == null && d[yField] != null);
  const nullXY = movies.filter(d => d[xField] == null && d[yField] == null);

  const xscale = d3.scaleLinear()
    .domain(d3.extent(valid, d => d[xField])).nice()
    .range([nullGap, width]);

  const yscale = d3.scaleLinear()
    .domain(d3.extent(valid, d => d[yField])).nice()
    .range([height - nullGap, 0]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xscale).tickFormat(d3.format("~s")));

  g.append("text")
    .attr("x", (nullGap + width) / 2).attr("y", height + 35)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text(xField);

  g.append("g")
    .call(d3.axisLeft(yscale).tickFormat(d3.format("~s")));

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(height - nullGap) / 2).attr("y", -40)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text(yField);

  g.selectAll(".valid")
    .data(valid)
    .join("circle")
    .attr("cx", d => xscale(d[xField]))
    .attr("cy", d => yscale(d[yField]))
    .attr("r", Math.sqrt(50 / Math.PI))
    .attr("fill", "steelblue")
    .attr("fill-opacity", 0.5);

  g.selectAll(".nullY")
    .data(nullY)
    .join("circle")
    .attr("cx", d => xscale(d[xField]))
    .attr("cy", height - nullSize / 2)
    .attr("r", Math.sqrt(50 / Math.PI))
    .attr("fill", "#aaa")
    .attr("fill-opacity", 0.2);

  g.selectAll(".nullX")
    .data(nullX)
    .join("circle")
    .attr("cx", nullSize / 2)
    .attr("cy", d => yscale(d[yField]))
    .attr("r", Math.sqrt(50 / Math.PI))
    .attr("fill", "#aaa")
    .attr("fill-opacity", 0.2);

  g.append("text")
    .attr("x", nullSize - 4)
    .attr("y", height + 13)
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "hanging")
    .attr("fill", "#999")
    .attr("font-size", "9px")
    .text(nullXY.length + " null");
})();
