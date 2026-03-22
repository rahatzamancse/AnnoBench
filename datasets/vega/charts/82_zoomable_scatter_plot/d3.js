const width = 500;
const height = 300;
const pad = { top: 10, left: 40, bottom: 20, right: 10 };

const svg = d3.select("body").append("svg")
  .attr("width", width + pad.left + pad.right)
  .attr("height", height + pad.top + pad.bottom);

const g = svg.append("g")
  .attr("transform", `translate(${pad.left},${pad.top})`);

(async () => {
  const data = await d3.json("../../data/normal-2d.json");

  const xExt = d3.extent(data, d => d.u);
  const yExt = d3.extent(data, d => d.v);

  const x = d3.scaleLinear()
    .domain(xExt)
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(yExt)
    .range([height, 0]);

  const xSpan = xExt[1] - xExt[0];
  const pointSize = Math.max(1, Math.min(1000, 20 / xSpan));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickSize(3))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#888"))
    .selectAll("text").style("font-family", "Monaco, Courier New");

  g.append("g")
    .call(d3.axisLeft(y).tickSize(3))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#888"))
    .selectAll("text").style("font-family", "Monaco, Courier New");

  g.append("clipPath")
    .attr("id", "clip")
    .append("rect")
    .attr("width", width)
    .attr("height", height);

  g.append("g")
    .attr("clip-path", "url(#clip)")
    .selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.u))
    .attr("cy", d => y(d.v))
    .attr("r", Math.sqrt(pointSize / Math.PI))
    .attr("fill", "steelblue")
    .attr("fill-opacity", 0.6);
})();
