const cellSize = 10;
const padding = 2;
const labelSpace = 120;

const vegaCategory = ["#4c78a8","#f58518","#e45756","#72b7b2","#54a24b","#eeca3b","#b279a2","#ff9da6","#9d755d","#bab0ac"];

const svg = d3.select("body").append("svg")
  .style("background", "white");

(async () => {
  const miserables = await d3.json("../../data/miserables.json");
  const nodes = miserables.nodes;
  const links = miserables.links;
  const count = nodes.length;
  const matrixSize = count * cellSize;

  const sortedNodes = [...nodes].sort((a, b) => a.group - b.group || a.index - b.index);
  const orderMap = new Map();
  sortedNodes.forEach((node, i) => {
    orderMap.set(node.index, i);
    node.order = i;
  });

  svg.attr("width", matrixSize + labelSpace + padding * 2)
    .attr("height", matrixSize + labelSpace + padding * 2);

  const g = svg.append("g")
    .attr("transform", `translate(${labelSpace},${labelSpace})`);

  const allGroups = [...new Set(nodes.map(n => n.group))].sort((a, b) => a - b);
  allGroups.push(count);
  const color = d3.scaleOrdinal().domain(allGroups).range(vegaCategory);

  const crossData = [];
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) {
      crossData.push({ x: i, y: j });
    }
  }

  g.selectAll(".bg")
    .data(crossData)
    .join("rect")
    .attr("class", "bg")
    .attr("x", d => d.x * cellSize)
    .attr("y", d => d.y * cellSize)
    .attr("width", cellSize - 1)
    .attr("height", cellSize - 1)
    .attr("fill", "#f5f5f5");

  const edgeData = [];
  links.forEach(link => {
    const sourceOrder = orderMap.get(link.source);
    const targetOrder = orderMap.get(link.target);
    const sourceNode = nodes[link.source];
    const targetNode = nodes[link.target];
    const group = sourceNode.group === targetNode.group ? sourceNode.group : count;

    edgeData.push({ x: sourceOrder, y: targetOrder, group });
    edgeData.push({ x: targetOrder, y: sourceOrder, group });
  });

  g.selectAll(".edge")
    .data(edgeData)
    .join("rect")
    .attr("class", "edge")
    .attr("x", d => d.x * cellSize)
    .attr("y", d => d.y * cellSize)
    .attr("width", cellSize - 1)
    .attr("height", cellSize - 1)
    .attr("fill", d => color(d.group));

  g.selectAll(".col-label")
    .data(sortedNodes)
    .join("text")
    .attr("class", "col-label")
    .attr("transform", d => `translate(${d.order * cellSize + cellSize / 2}, -2) rotate(-90)`)
    .attr("text-anchor", "start")
    .attr("dominant-baseline", "middle")
    .attr("font-size", 10)
    .attr("fill", "black")
    .text(d => d.name);

  g.selectAll(".row-label")
    .data(sortedNodes)
    .join("text")
    .attr("class", "row-label")
    .attr("x", -2)
    .attr("y", d => d.order * cellSize + cellSize / 2)
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "middle")
    .attr("font-size", 10)
    .attr("fill", "black")
    .text(d => d.name);
})();
