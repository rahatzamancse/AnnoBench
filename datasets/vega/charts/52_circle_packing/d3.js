const width = 600;
const height = 600;
const padding = 5;

const category20 = [
  "#1f77b4", "#aec7e8", "#ff7f0e", "#ffbb78", "#2ca02c",
  "#98df8a", "#d62728", "#ff9896", "#9467bd", "#c5b0d5",
  "#8c564b", "#c49c94", "#e377c2", "#f7b6d2", "#7f7f7f",
  "#c7c7c7", "#bcbd22", "#dbdb8d", "#17becf", "#9edae5"
];

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

(async () => {
  const rawData = await d3.json("../../data/flare.json");

  const root = d3.stratify()
    .id(d => d.id)
    .parentId(d => d.parent)(rawData)
    .sum(d => d.size)
    .sort((a, b) => a.value - b.value);

  d3.pack().size([width, height])(root);

  const depths = [...new Set(root.descendants().map(d => d.depth))].sort((a, b) => a - b);
  const color = d3.scaleOrdinal().domain(depths).range(category20);

  svg.selectAll("circle")
    .data(root.descendants())
    .join("circle")
    .attr("cx", d => d.x)
    .attr("cy", d => d.y)
    .attr("r", d => d.r)
    .attr("fill", d => color(d.depth))
    .attr("stroke", "white")
    .attr("stroke-width", 0.5);
})();
