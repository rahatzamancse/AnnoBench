const width = 200;
const height = 200;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const data = [12, 23, 47, 6, 52, 19];

const cx = width / 2;
const cy = height / 2;

const rScale = d3.scaleSqrt()
  .domain([0, d3.max(data)])
  .range([20, 100]);

const pie = d3.pie()
  .sort(null)
  .value(d => d);

const pieData = pie(data);

const g = svg.append("g")
  .attr("transform", `translate(${cx},${cy})`);

g.selectAll("path")
  .data(pieData)
  .join("path")
  .attr("d", d => d3.arc()
    .innerRadius(20)
    .outerRadius(rScale(d.data))
    .startAngle(d.startAngle)
    .endAngle(d.endAngle)()
  )
  .attr("fill", "#ccc")
  .attr("stroke", "#fff");

g.selectAll("text")
  .data(pieData)
  .join("text")
  .attr("x", d => {
    const midAngle = (d.startAngle + d.endAngle) / 2;
    return (rScale(d.data) + 8) * Math.sin(midAngle);
  })
  .attr("y", d => {
    const midAngle = (d.startAngle + d.endAngle) / 2;
    return -(rScale(d.data) + 8) * Math.cos(midAngle);
  })
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .attr("fill", "#000")
  .text(d => d.data);
