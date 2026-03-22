const width = 800;
const height = 100;
const paddingLeft = 5;
const paddingRight = 5;
const paddingTop = 0;
const paddingBottom = 20;
const radius = 8;

const svg = d3.select("body").append("svg")
  .attr("width", width + paddingLeft + paddingRight)
  .attr("height", height + paddingTop + paddingBottom + 30);

const g = svg.append("g")
  .attr("transform", `translate(${paddingLeft},${paddingTop})`);

(async () => {
  const miserables = await d3.json("../../data/miserables.json");
  const people = miserables.nodes;

  const groups = [...new Set(people.map(d => d.group))].sort((a, b) => a - b);

  const xscale = d3.scaleBand()
    .domain(groups)
    .range([0, width]);

  const color = d3.scaleOrdinal()
    .domain(groups)
    .range(d3.schemeCategory10.concat(d3.schemeCategory10));

  const simulation = d3.forceSimulation(people)
    .force("x", d3.forceX(d => xscale(d.group) + xscale.bandwidth() / 2).strength(0.2))
    .force("y", d3.forceY(height / 2).strength(0.1))
    .force("collide", d3.forceCollide(radius).iterations(1))
    .stop();

  for (let i = 0; i < 300; i++) simulation.tick();

  g.selectAll("circle")
    .data(people)
    .join("circle")
    .attr("cx", d => d.x)
    .attr("cy", d => d.y)
    .attr("r", radius)
    .attr("fill", d => color(d.group))
    .attr("stroke", "white")
    .attr("stroke-width", 1);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xscale));
})();
