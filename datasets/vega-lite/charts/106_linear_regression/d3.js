const width = 300;
const height = 300;
const margin = {top: 15, right: 20, bottom: 40, left: 60};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

d3.json("../../data/movies.json").then(raw => {
  const data = raw.filter(d =>
    d["Rotten Tomatoes Rating"] != null && isFinite(+d["Rotten Tomatoes Rating"]) &&
    d["IMDB Rating"] != null && isFinite(+d["IMDB Rating"])
  );

  const xVals = data.map(d => +d["Rotten Tomatoes Rating"]);
  const yVals = data.map(d => +d["IMDB Rating"]);

  const n = xVals.length;
  const sumX = d3.sum(xVals);
  const sumY = d3.sum(yVals);
  const sumXY = d3.sum(xVals.map((x, i) => x * yVals[i]));
  const sumX2 = d3.sum(xVals.map(x => x * x));
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  const ssRes = d3.sum(yVals.map((y, i) => Math.pow(y - (slope * xVals[i] + intercept), 2)));
  const ssTot = d3.sum(yVals.map(y => Math.pow(y - meanY, 2)));
  const rSquared = 1 - ssRes / ssTot;

  const xExtent = d3.extent(xVals);
  const regLine = [
    {"Rotten Tomatoes Rating": xExtent[0], "IMDB Rating": slope * xExtent[0] + intercept},
    {"Rotten Tomatoes Rating": xExtent[1], "IMDB Rating": slope * xExtent[1] + intercept}
  ];

  const allX = [...xVals, ...regLine.map(d => d["Rotten Tomatoes Rating"])];
  const allY = [...yVals, ...regLine.map(d => d["IMDB Rating"])];

  const x = d3.scaleLinear()
    .domain([0, d3.max(allX)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(allY)]).nice()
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
    .attr("cx", d => x(+d["Rotten Tomatoes Rating"]))
    .attr("cy", d => y(+d["IMDB Rating"]))
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "#4c78a8")
    .attr("opacity", 0.7);

  g.append("line")
    .attr("x1", x(regLine[0]["Rotten Tomatoes Rating"]))
    .attr("y1", y(regLine[0]["IMDB Rating"]))
    .attr("x2", x(regLine[1]["Rotten Tomatoes Rating"]))
    .attr("y2", y(regLine[1]["IMDB Rating"]))
    .attr("stroke", "firebrick")
    .attr("stroke-width", 2);

  g.append("text")
    .attr("x", width)
    .attr("y", -5)
    .attr("text-anchor", "end")
    .attr("fill", "firebrick")
    .attr("font-size", "11px")
    .attr("dominant-baseline", "middle")
    .text(`R²: ${rSquared.toFixed(2)}`);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Rotten Tomatoes Rating");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("IMDB Rating");
});
