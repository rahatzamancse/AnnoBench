const width = 720;
const height = 720;
const padding = 5;
const radius = 280;
const originX = width / 2;
const originY = height / 2;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

(async () => {
  const rawData = await d3.json("../../data/flare.json");

  const root = d3.stratify()
    .id(d => d.id)
    .parentId(d => d.parent)(rawData);

  d3.tree().size([2 * Math.PI, radius])(root);

  const maxDepth = d3.max(root.descendants(), d => d.depth);
  const color = d3.scaleSequential(d3.interpolateMagma).domain([0, maxDepth]);

  function project(node) {
    const angle = node.x;
    const r = node.y;
    return [originX + r * Math.sin(angle), originY - r * Math.cos(angle)];
  }

  svg.selectAll("line.link")
    .data(root.links())
    .join("line")
    .attr("x1", d => project(d.source)[0])
    .attr("y1", d => project(d.source)[1])
    .attr("x2", d => project(d.target)[0])
    .attr("y2", d => project(d.target)[1])
    .attr("stroke", "#ccc");

  const nodeRadius = Math.sqrt(100 / Math.PI);

  svg.selectAll("circle.node")
    .data(root.descendants())
    .join("circle")
    .attr("cx", d => project(d)[0])
    .attr("cy", d => project(d)[1])
    .attr("r", nodeRadius)
    .attr("fill", d => color(d.depth))
    .attr("stroke", "#fff");

  svg.selectAll("text.label")
    .data(root.descendants())
    .join("text")
    .each(function(d) {
      const [px, py] = project(d);
      const angleDeg = d.x * 180 / Math.PI - 90;
      const leftside = d.x >= Math.PI;
      const rotation = leftside ? angleDeg + 180 : angleDeg;
      d3.select(this)
        .attr("transform", `translate(${px},${py}) rotate(${rotation})`)
        .attr("dx", (leftside ? -1 : 1) * 6)
        .attr("text-anchor", leftside ? "end" : "start")
        .attr("dominant-baseline", "middle")
        .attr("font-size", 9)
        .text(d.data.name);
    });
})();
