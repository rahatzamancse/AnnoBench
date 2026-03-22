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

  const x = d3.scaleLinear().domain(xExt).range([0, width]);
  const y = d3.scaleLinear().domain(yExt).range([height, 0]);

  const uBinner = d3.bin().domain(xExt).thresholds(12).value(d => d.u);
  const uBins = uBinner(data);

  const density = [];
  uBins.forEach(uBin => {
    const vBinner = d3.bin().domain(yExt).thresholds(12).value(d => d.v);
    const vBins = vBinner(uBin);
    vBins.forEach(vBin => {
      if (vBin.length > 0) {
        density.push({
          ustart: uBin.x0, uend: uBin.x1,
          vstart: vBin.x0, vend: vBin.x1,
          count: vBin.length
        });
      }
    });
  });

  const maxCount = d3.max(density, d => d.count);
  const colorScale = d3.scaleSequential()
    .domain([1, maxCount])
    .interpolator(d3.interpolateBlues);

  g.append("clipPath")
    .attr("id", "clip")
    .append("rect")
    .attr("width", width)
    .attr("height", height);

  const clipG = g.append("g").attr("clip-path", "url(#clip)");

  clipG.selectAll(".bin-rect")
    .data(density)
    .join("rect")
    .attr("x", d => x(d.ustart))
    .attr("y", d => y(d.vend))
    .attr("width", d => Math.max(0, x(d.uend) - x(d.ustart)))
    .attr("height", d => Math.max(0, y(d.vstart) - y(d.vend)))
    .attr("fill", d => colorScale(d.count));

  const xSpan = xExt[1] - xExt[0];
  const pointSize = Math.max(1, Math.min(1000, 20 / xSpan));

  clipG.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.u))
    .attr("cy", d => y(d.v))
    .attr("r", Math.sqrt(pointSize / Math.PI))
    .attr("fill", "black")
    .attr("fill-opacity", 0.6);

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
})();
