const width = 600;
const height = 600;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

function relativeLuminance(color) {
  const {r, g, b} = d3.rgb(color);
  const rs = r / 255, gs = g / 255, bs = b / 255;
  const R = rs <= 0.03928 ? rs / 12.92 : Math.pow((rs + 0.055) / 1.055, 2.4);
  const G = gs <= 0.03928 ? gs / 12.92 : Math.pow((gs + 0.055) / 1.055, 2.4);
  const B = bs <= 0.03928 ? bs / 12.92 : Math.pow((bs + 0.055) / 1.055, 2.4);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

(async () => {
  const rawData = await d3.json("../../data/flare.json");

  const root = d3.stratify()
    .id(d => d.id)
    .parentId(d => d.parent)(rawData)
    .sum(d => d.size)
    .sort((a, b) => a.value - b.value);

  d3.pack().size([width, height])(root);

  const maxDepth = d3.max(root.descendants(), d => d.depth);
  const color = d => d3.interpolateMagma(d.depth / maxDepth);

  svg.selectAll("circle")
    .data(root.descendants())
    .join("circle")
    .attr("cx", d => d.x)
    .attr("cy", d => d.y)
    .attr("r", d => d.r)
    .attr("fill", d => color(d))
    .attr("stroke", d => relativeLuminance(color(d)) > 0.5 ? "black" : "white")
    .attr("stroke-width", 0.5)
    .attr("stroke-opacity", 0.5);
})();
