const width = 600;
const height = 600;
const padding = 5;
const outerRadius = width / 2;

const tableau20 = [
  "#4e79a7", "#a0cbe8", "#f28e2b", "#ffbe7d", "#59a14f",
  "#8cd17d", "#b6992d", "#f1ce63", "#499894", "#86bcb6",
  "#e15759", "#ff9d9a", "#79706e", "#bab0ac", "#d37295",
  "#fabfd2", "#b07aa1", "#d4a6c8", "#9d7660", "#d7b5a6"
];

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${width / 2},${height / 2})`);

(async () => {
  const rawData = await d3.json("../../data/flare.json");

  const root = d3.stratify()
    .id(d => d.id)
    .parentId(d => d.parent)(rawData)
    .sum(d => d.size)
    .sort((a, b) => a.value - b.value);

  d3.partition().size([2 * Math.PI, outerRadius])(root);

  const depths = [...new Set(root.descendants().map(d => d.depth))].sort((a, b) => a - b);
  const color = d3.scaleOrdinal().domain(depths).range(tableau20);

  const arc = d3.arc()
    .startAngle(d => d.x0)
    .endAngle(d => d.x1)
    .innerRadius(d => d.y0)
    .outerRadius(d => d.y1);

  g.selectAll("path")
    .data(root.descendants())
    .join("path")
    .attr("d", arc)
    .attr("fill", d => color(d.depth))
    .attr("stroke", "white")
    .attr("stroke-width", 0.5);
})();
