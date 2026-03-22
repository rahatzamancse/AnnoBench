const width = 800;
const height = 400;
const padding = 35;
const margin = { top: 40, right: 10, bottom: 40, left: 50 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right + padding * 2)
  .attr("height", height + margin.top + margin.bottom + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left + padding},${margin.top + padding})`);

// Default signal: 25 data points (<=50, so render as bars)
// Since Vega uses random(), generate deterministic pseudo-random values
function seededRandom(seed) {
  let s = seed;
  return function() {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const rng = seededRandom(42);
const dataPoints = 25;

const data = [];
for (let i = 1; i <= dataPoints; i++) {
  data.push({ id: i, value: Math.ceil(rng() * 100) });
}

const x = d3.scaleBand()
  .domain(data.map(d => d.id))
  .range([10, width - 10])
  .padding(0.05);

const y = d3.scaleLinear()
  .domain([0, 100])
  .range([height, 0]);

// Bottom axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).tickSize(0))
  .call(g => g.select(".domain").remove())
  .selectAll("text")
  .attr("font-family", "Tahoma")
  .attr("font-size", 12)
  .attr("fill", "gray");

// Left axis with grid
g.append("g")
  .call(d3.axisLeft(y).tickSize(0))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line")
    .clone()
    .attr("x2", width)
    .attr("stroke", "#ddd"))
  .selectAll("text")
  .attr("font-family", "Tahoma")
  .attr("font-size", 12)
  .attr("fill", "gray");

// Bars
g.selectAll(".bar")
  .data(data)
  .join("rect")
  .attr("class", "bar")
  .attr("x", d => x(d.id))
  .attr("width", x.bandwidth())
  .attr("y", d => y(d.value))
  .attr("height", d => height - y(d.value))
  .attr("fill", "#4682b4");

// Value labels on top of bars
g.selectAll(".bar-label")
  .data(data)
  .join("text")
  .attr("class", "bar-label")
  .attr("x", d => x(d.id) + x.bandwidth() / 2)
  .attr("y", d => y(d.value) - 8)
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .attr("fill", "#000")
  .attr("font-family", "Tahoma")
  .attr("font-size", 14)
  .text(d => d.value);
