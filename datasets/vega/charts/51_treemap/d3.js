const width = 960;
const height = 500;
const padding = 2.5;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const treemapColors = [
  "#3182bd", "#6baed6", "#9ecae1", "#c6dbef", "#e6550d",
  "#fd8d3c", "#fdae6b", "#fdd0a2", "#31a354", "#74c476",
  "#a1d99b", "#c7e9c0", "#756bb1", "#9e9ac8", "#bcbddc",
  "#dadaeb", "#636363", "#969696", "#bdbdbd", "#d9d9d9"
];

const fontSizeByDepth = [256, 28, 20, 14];
const opacityByDepth = [0.15, 0.5, 0.8, 1.0];

(async () => {
  const rawData = await d3.json("../../data/flare.json");

  const root = d3.stratify()
    .id(d => d.id)
    .parentId(d => d.parent)(rawData)
    .sum(d => d.size)
    .sort((a, b) => a.value - b.value);

  d3.treemap()
    .size([width, height])
    .tile(d3.treemapSquarify.ratio(1.6))
    (root);

  const internalNodes = root.descendants().filter(d => d.children);
  const leaves = root.leaves();

  const color = d3.scaleOrdinal()
    .domain(internalNodes.map(d => d.data.name))
    .range(treemapColors);

  svg.selectAll("rect.node")
    .data(internalNodes)
    .join("rect")
    .attr("x", d => d.x0)
    .attr("y", d => d.y0)
    .attr("width", d => d.x1 - d.x0)
    .attr("height", d => d.y1 - d.y0)
    .attr("fill", d => color(d.data.name));

  svg.selectAll("rect.leaf")
    .data(leaves)
    .join("rect")
    .attr("x", d => d.x0)
    .attr("y", d => d.y0)
    .attr("width", d => d.x1 - d.x0)
    .attr("height", d => d.y1 - d.y0)
    .attr("fill", "transparent")
    .attr("stroke", "#fff");

  svg.selectAll("text.label")
    .data(internalNodes)
    .join("text")
    .attr("x", d => (d.x0 + d.x1) / 2)
    .attr("y", d => (d.y0 + d.y1) / 2)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "middle")
    .attr("font-family", "Helvetica Neue, Arial")
    .attr("fill", "#000")
    .attr("font-size", d => fontSizeByDepth[d.depth] || 14)
    .attr("fill-opacity", d => opacityByDepth[d.depth] || 1.0)
    .text(d => d.data.name);
})();
