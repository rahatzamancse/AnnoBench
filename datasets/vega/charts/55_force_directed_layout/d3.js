const width = 700;
const height = 500;
const nodeRadius = 8;
const nodeCharge = -30;
const linkDistance = 30;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

(async () => {
  const miserables = await d3.json("../../data/miserables.json");
  const nodes = miserables.nodes.map(d => ({ ...d }));
  const links = miserables.links.map(d => ({ ...d }));

  const color = d3.scaleOrdinal()
    .domain([...new Set(nodes.map(d => d.group))])
    .range(d3.schemeTableau10.concat(d3.schemePastel1).concat(d3.schemePastel2));

  const simulation = d3.forceSimulation(nodes)
    .force("center", d3.forceCenter(width / 2, height / 2))
    .force("collide", d3.forceCollide(nodeRadius))
    .force("charge", d3.forceManyBody().strength(nodeCharge))
    .force("link", d3.forceLink(links).id((d, i) => i).distance(linkDistance))
    .stop();

  for (let i = 0; i < 300; i++) simulation.tick();

  svg.append("g")
    .selectAll("line")
    .data(links)
    .join("line")
    .attr("x1", d => d.source.x)
    .attr("y1", d => d.source.y)
    .attr("x2", d => d.target.x)
    .attr("y2", d => d.target.y)
    .attr("stroke", "#ccc")
    .attr("stroke-width", 0.5);

  svg.append("g")
    .selectAll("circle")
    .data(nodes)
    .join("circle")
    .attr("cx", d => d.x)
    .attr("cy", d => d.y)
    .attr("r", nodeRadius)
    .attr("fill", d => color(d.group))
    .attr("stroke", "white")
    .attr("stroke-width", 1);
})();
