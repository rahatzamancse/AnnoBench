const width = 770;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .style("background", "white");

(async () => {
  const miserables = await d3.json("../../data/miserables.json");
  const nodes = miserables.nodes.map((d, i) => ({ ...d, index: i, order: i + 1 }));
  const edges = miserables.links.map(d => ({ ...d }));

  const sourceDeg = d3.rollup(edges, v => v.length, d => d.source);
  const targetDeg = d3.rollup(edges, v => v.length, d => d.target);
  nodes.forEach(d => {
    d.degree = (sourceDeg.get(d.index) || 0) + (targetDeg.get(d.index) || 0);
  });

  const position = d3.scaleBand()
    .domain(nodes.map(d => d.order))
    .range([0, width]);

  const color = d3.scaleOrdinal()
    .domain([...new Set(nodes.map(d => d.group))])
    .range(d3.schemeCategory10);

  const indexToNode = new Map(nodes.map(d => [d.index, d]));

  let maxArcRadius = 0;
  edges.forEach(d => {
    const sn = indexToNode.get(d.source);
    const tn = indexToNode.get(d.target);
    if (!sn || !tn) return;
    const x1 = position(sn.order) + position.bandwidth() / 2;
    const x2 = position(tn.order) + position.bandwidth() / 2;
    const r = Math.abs(x2 - x1) / 2;
    if (r > maxArcRadius) maxArcRadius = r;
  });

  const textSpace = 100;
  const yBase = maxArcRadius;
  const svgHeight = yBase + textSpace;
  svg.attr("height", svgHeight + padding * 2);

  const g = svg.append("g")
    .attr("transform", `translate(${padding},${padding})`);

  edges.forEach(d => {
    const sourceNode = indexToNode.get(d.source);
    const targetNode = indexToNode.get(d.target);
    if (!sourceNode || !targetNode) return;
    const x1 = position(sourceNode.order) + position.bandwidth() / 2;
    const x2 = position(targetNode.order) + position.bandwidth() / 2;
    const sx = Math.min(x1, x2);
    const tx = Math.max(x1, x2);
    const r = (tx - sx) / 2;
    g.append("path")
      .attr("d", `M${sx},${yBase} A${r},${r} 0 0,1 ${tx},${yBase}`)
      .attr("fill", "none")
      .attr("stroke", "#000")
      .attr("stroke-opacity", 0.2)
      .attr("stroke-width", d.value || 1);
  });

  nodes.forEach(d => {
    const cx = position(d.order) + position.bandwidth() / 2;
    const size = d.degree * 5 + 10;
    const r = Math.sqrt(size / Math.PI);
    g.append("circle")
      .attr("cx", cx)
      .attr("cy", yBase)
      .attr("r", r)
      .attr("fill", color(d.group));
  });

  nodes.forEach(d => {
    const x = position(d.order) + position.bandwidth() / 2;
    g.append("text")
      .attr("x", x)
      .attr("y", yBase + 7)
      .attr("font-size", 9)
      .attr("text-anchor", "end")
      .attr("dominant-baseline", "middle")
      .attr("transform", `rotate(-90,${x},${yBase + 7})`)
      .text(d.name);
  });
})();
