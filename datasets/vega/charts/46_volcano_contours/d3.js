const width = 960;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .style("background", "white");

(async () => {
  const volcano = await d3.json("../../data/volcano.json");
  const gridWidth = volcano.width;
  const gridHeight = volcano.height;
  const values = volcano.values;
  const height = Math.round(gridHeight * width / gridWidth);

  svg.attr("height", height);

  const thresholds = d3.range(90, 195, 5);

  const blueOrangeColors = [
    "#134b85", "#3f7ab5", "#7eaed3", "#b4d5e9", "#f0efef",
    "#f9d4a6", "#f0a15a", "#d56c29", "#8a3004"
  ];
  const colorInterp = d3.piecewise(d3.interpolateRgb, blueOrangeColors);
  const color = d3.scaleSequential(colorInterp).domain([90, 190]);

  const contours = d3.contours()
    .size([gridWidth, gridHeight])
    .smooth(true)
    .thresholds(thresholds)(values);

  const path = d3.geoPath(
    d3.geoIdentity().scale(width / gridWidth)
  );

  svg.selectAll("path")
    .data(contours)
    .join("path")
    .attr("d", path)
    .attr("fill", d => color(d.value))
    .attr("stroke", "#ccc")
    .attr("stroke-width", 1);
})();
