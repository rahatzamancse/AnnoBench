const width = 500;
const layers = 2;
const layerHeight = Math.floor(200 / layers);
const vheight = layerHeight * layers;
const opacity = Math.pow(layers, -2 / 3);
const margin = { top: 5, right: 5, bottom: 25, left: 5 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", layerHeight + margin.top + margin.bottom);

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const data = [
  {x: 1, y: 28}, {x: 2, y: 55}, {x: 3, y: 43}, {x: 4, y: 91},
  {x: 5, y: 81}, {x: 6, y: 53}, {x: 7, y: 19}, {x: 8, y: 87},
  {x: 9, y: 52}, {x: 10, y: 48}, {x: 11, y: 24}, {x: 12, y: 49},
  {x: 13, y: 87}, {x: 14, y: 66}, {x: 15, y: 17}, {x: 16, y: 27},
  {x: 17, y: 68}, {x: 18, y: 16}, {x: 19, y: 49}, {x: 20, y: 15}
];

const xScale = d3.scaleLinear()
  .domain(d3.extent(data, d => d.x))
  .range([0, width]);

const yScale = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.y)]).nice()
  .range([vheight, 0]);

const area = d3.area()
  .curve(d3.curveMonotoneX)
  .x(d => xScale(d.x))
  .y0(yScale(0))
  .y1(d => yScale(d.y));

const clipGroup = g.append("g")
  .attr("clip-path", "url(#horizon-clip)");

g.append("defs").append("clipPath")
  .attr("id", "horizon-clip")
  .append("rect")
  .attr("width", width)
  .attr("height", layerHeight);

for (let i = 0; i < layers; i++) {
  clipGroup.append("path")
    .datum(data)
    .attr("d", area)
    .attr("fill", "steelblue")
    .attr("fill-opacity", opacity)
    .attr("transform", `translate(0,${-i * layerHeight})`);
}

g.append("g")
  .attr("transform", `translate(0,${layerHeight})`)
  .call(d3.axisBottom(xScale).ticks(20));
