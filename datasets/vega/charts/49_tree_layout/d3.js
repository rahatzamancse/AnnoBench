const width = 600;
const height = 1600;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

(async () => {
  const rawData = await d3.json("../../data/flare.json");

  const root = d3.stratify()
    .id(d => d.id)
    .parentId(d => d.parent)(rawData);

  d3.tree().size([height, width - 100])(root);

  const maxDepth = d3.max(root.descendants(), d => d.depth);
  const color = d3.scaleSequential(d3.interpolateMagma).domain([0, maxDepth]);

  svg.selectAll("path")
    .data(root.links())
    .join("path")
    .attr("fill", "none")
    .attr("stroke", "#ccc")
    .attr("d", d3.linkHorizontal().x(d => d.y).y(d => d.x));

  const nodeRadius = Math.sqrt(100 / Math.PI);

  svg.selectAll("circle")
    .data(root.descendants())
    .join("circle")
    .attr("cx", d => d.y)
    .attr("cy", d => d.x)
    .attr("r", nodeRadius)
    .attr("fill", d => color(d.depth))
    .attr("stroke", "#fff");

  svg.selectAll("text")
    .data(root.descendants())
    .join("text")
    .attr("x", d => d.y)
    .attr("y", d => d.x)
    .attr("dx", d => d.children ? -7 : 7)
    .attr("text-anchor", d => d.children ? "end" : "start")
    .attr("dominant-baseline", "middle")
    .attr("font-size", 9)
    .text(d => d.data.name);
})();
