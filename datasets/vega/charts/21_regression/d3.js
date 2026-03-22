const width = 500;
const height = 500;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 60)
  .attr("height", height + padding * 2 + 50);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 40},${padding + 10})`);

(async () => {
  const raw = await d3.json("../../data/movies.json");
  const data = raw.filter(d => d["Rotten Tomatoes Rating"] != null && d["IMDB Rating"] != null);

  const x = d3.scaleLinear()
    .domain(d3.extent(data, d => d["Rotten Tomatoes Rating"]))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => d["IMDB Rating"]))
    .range([height, 0]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.append("g")
    .call(d3.axisLeft(y));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d["Rotten Tomatoes Rating"]))
    .attr("cy", d => y(d["IMDB Rating"]))
    .attr("r", Math.sqrt(16 / Math.PI))
    .attr("fill", "black")
    .attr("fill-opacity", 0.5);

  const xVals = data.map(d => d["Rotten Tomatoes Rating"]);
  const yVals = data.map(d => d["IMDB Rating"]);
  const n = xVals.length;
  const sumX = d3.sum(xVals);
  const sumY = d3.sum(yVals);
  const sumXY = d3.sum(xVals.map((xi, i) => xi * yVals[i]));
  const sumX2 = d3.sum(xVals.map(xi => xi * xi));
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;

  const xDomain = x.domain();
  const lineData = [
    { u: xDomain[0], v: slope * xDomain[0] + intercept },
    { u: xDomain[1], v: slope * xDomain[1] + intercept }
  ];

  g.append("line")
    .attr("x1", x(lineData[0].u))
    .attr("y1", y(lineData[0].v))
    .attr("x2", x(lineData[1].u))
    .attr("y2", y(lineData[1].v))
    .attr("stroke", "firebrick")
    .attr("stroke-width", 2);
})();
