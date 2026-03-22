const width = 500;
const padding = 5;
const chartHeight = 100;
const chartPadding = 50;
const totalHeight = (chartHeight + chartPadding) * 3;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", totalHeight + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

(async () => {
  const flights = await d3.json("../../data/flights-200k.json");

  const delayExtent = [-60, 180];
  const timeExtent = [0, 24];
  const distExtent = [0, 2400];
  const delayStep = 10;
  const timeStep = 1;
  const distStep = 100;

  function bin(data, field, extent, step) {
    const bins = new Map();
    data.forEach(d => {
      const v = d[field];
      if (v < extent[0] || v >= extent[1]) return;
      const b0 = Math.floor((v - extent[0]) / step) * step + extent[0];
      const b1 = b0 + step;
      const key = `${b0}-${b1}`;
      bins.set(key, (bins.get(key) || 0) + 1);
    });
    return Array.from(bins, ([key, count]) => {
      const [b0, b1] = key.split("-").map(Number);
      return { b0, b1, count };
    }).sort((a, b) => a.b0 - b.b0);
  }

  const histograms = [
    { field: "delay", extent: delayExtent, step: delayStep, title: "Arrival Delay (min)" },
    { field: "time", extent: timeExtent, step: timeStep, title: "Local Departure Time (hour)" },
    { field: "distance", extent: distExtent, step: distStep, title: "Travel Distance (miles)" }
  ];

  histograms.forEach((cfg, idx) => {
    const bins = bin(flights, cfg.field, cfg.extent, cfg.step);
    const yOffset = idx * (chartHeight + chartPadding) + 20;

    const xScale = d3.scaleLinear()
      .domain(cfg.extent)
      .range([0, width]);

    const yScale = d3.scaleLinear()
      .domain([0, d3.max(bins, d => d.count)])
      .range([chartHeight, 0]);

    const chartG = g.append("g")
      .attr("transform", `translate(0,${yOffset})`);

    chartG.append("text")
      .attr("y", -5)
      .attr("font-size", 14)
      .attr("font-weight", 500)
      .attr("fill", "black")
      .text(cfg.title);

    chartG.selectAll("rect.bar")
      .data(bins)
      .join("rect")
      .attr("class", "bar")
      .attr("x", d => xScale(d.b0))
      .attr("width", d => Math.max(0, xScale(d.b1) - xScale(d.b0) - 1))
      .attr("y", d => yScale(d.count))
      .attr("height", d => chartHeight - yScale(d.count))
      .attr("fill", "steelblue");

    chartG.append("g")
      .attr("transform", `translate(0,${chartHeight})`)
      .call(d3.axisBottom(xScale));
  });
})();
