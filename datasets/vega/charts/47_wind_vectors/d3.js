const width = 800;
const height = 600;
const padding = 5;
const maxSize = 250;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "#111");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

(async () => {
  const data = await d3.csv("../../data/windvectors.csv", d3.autoType);

  const longitudes = [...new Set(data.map(d => d.longitude))].sort((a, b) => a - b);
  const latitudes = [...new Set(data.map(d => d.latitude))].sort((a, b) => a - b);

  const x = d3.scalePoint()
    .domain(longitudes)
    .range([0, width])
    .padding(0.5);

  const y = d3.scalePoint()
    .domain(latitudes)
    .range([height, 0])
    .padding(0.5);

  const sizeScale = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.speed)])
    .range([0, maxSize]);

  const color = d3.scaleSequential(d3.interpolateRainbow)
    .domain([0, 360]);

  function wedgePath(size) {
    if (size <= 0) return "";
    const r = Math.sqrt(size) * 0.6;
    return `M0,${-r}L${r * 0.4},${r * 0.5}Q0,${r * 0.25},${-r * 0.4},${r * 0.5}Z`;
  }

  g.selectAll("path")
    .data(data)
    .join("path")
    .attr("transform", d => {
      const cx = x(d.longitude);
      const cy = y(d.latitude);
      return `translate(${cx},${cy}) rotate(${d.dir + 180})`;
    })
    .attr("d", d => wedgePath(sizeScale(d.speed)))
    .attr("fill", d => color(d.dir));
})();
