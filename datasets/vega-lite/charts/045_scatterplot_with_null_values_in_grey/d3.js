const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 40, left: 60};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

d3.json("../../data/movies.json").then(data => {
  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d["IMDB Rating"] || 0)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d["Rotten Tomatoes Rating"] || 0)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => {
      const v = d["IMDB Rating"];
      return x(v == null || !isFinite(+v) ? 0 : +v);
    })
    .attr("cy", d => {
      const v = d["Rotten Tomatoes Rating"];
      return y(v == null || !isFinite(+v) ? 0 : +v);
    })
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", d =>
      d["IMDB Rating"] == null || d["Rotten Tomatoes Rating"] == null ? "#aaa" : "#4c78a8"
    )
    .attr("opacity", 0.7);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("IMDB Rating");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Rotten Tomatoes Rating");
});
