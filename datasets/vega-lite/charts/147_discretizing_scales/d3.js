const svg = d3.select("body").append("svg");

const padding = 5;
const data = [
  { a: "A", b: 28 }, { a: "B", b: 55 }, { a: "C", b: 43 },
  { a: "D", b: 91 }, { a: "E", b: 81 }, { a: "F", b: 53 },
  { a: "G", b: 19 }, { a: "H", b: 87 }, { a: "I", b: 52 }
];

const childWidth = 20;
const yStep = 20;
const dotX = childWidth / 2;
const sectionGap = 20;
const values = data.map(d => d.b).sort(d3.ascending);
const bExtent = d3.extent(values);

const yScale = d3.scalePoint()
  .domain(values)
  .range([yStep * 0.5, yStep * (values.length - 0.5)])
  .padding(0.5);

const chartHeight = yStep * values.length;

// Quantize scale
const quantizeColor = d3.scaleQuantize().domain(bExtent).range(d3.schemeBlues[4]);
const quantizeSize = d3.scaleQuantize().domain(bExtent).range([4, 123, 242, 361]);

// Quantile scale
const quantileColor = d3.scaleQuantile().domain(values).range(d3.schemeMagma ? ["#000004", "#51127c", "#b73779", "#fc8961", "#fcfdbf"] : d3.schemeInferno[5]);
const quantileSize = d3.scaleQuantile().domain(values).range([80, 160, 240, 320, 400]);

// Threshold scale
const thresholdColor = d3.scaleThreshold().domain([30, 70]).range(["#440154", "#21918c", "#fde725"]);
const thresholdSize = d3.scaleThreshold().domain([30, 70]).range([80, 200, 320]);

const sections = [
  { title: "Quantize", color: quantizeColor, size: quantizeSize },
  { title: "Quantile", color: quantileColor, size: quantileSize },
  { title: "Threshold", color: thresholdColor, size: thresholdSize }
];

const legendWidth = 80;
const sectionWidth = childWidth + legendWidth + 30;
const totalWidth = sections.length * sectionWidth + sectionGap * (sections.length - 1);

svg.attr("width", totalWidth + padding * 2)
  .attr("height", chartHeight + padding * 2 + 20)
  .style("background", "white");

const g = svg.append("g").attr("transform", `translate(${padding},${padding})`);

sections.forEach((sec, si) => {
  const offsetX = si * (sectionWidth + sectionGap);
  const sg = g.append("g").attr("transform", `translate(${offsetX},0)`);

  // Y axis (no domain, no ticks, just labels)
  data.forEach(d => {
    sg.append("text")
      .attr("x", -5)
      .attr("y", yScale(d.b))
      .attr("dy", "0.35em")
      .attr("text-anchor", "end")
      .attr("font-size", "10px")
      .text(d.b);
  });

  // Circles
  data.forEach(d => {
    const r = Math.sqrt(sec.size(d.b) / Math.PI);
    sg.append("circle")
      .attr("cx", dotX)
      .attr("cy", yScale(d.b))
      .attr("r", r)
      .attr("fill", sec.color(d.b))
      .attr("opacity", 0.7);
  });

  // Legend
  const lg = sg.append("g").attr("transform", `translate(${childWidth + 15}, 0)`);
  lg.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text(sec.title);

  let legendItems;
  if (sec.title === "Quantize") {
    legendItems = quantizeColor.range().map((c, i) => {
      const [lo, hi] = quantizeColor.invertExtent(c);
      return { color: c, size: quantizeSize.range()[i], label: `${Math.round(lo)} – ${Math.round(hi)}` };
    });
  } else if (sec.title === "Quantile") {
    legendItems = quantileColor.range().map((c, i) => {
      const q = quantileColor.quantiles();
      const lo = i === 0 ? d3.min(values) : q[i - 1];
      const hi = i < q.length ? q[i] : d3.max(values);
      return { color: c, size: quantileSize.range()[i], label: `${Math.round(lo)} – ${Math.round(hi)}` };
    });
  } else {
    legendItems = thresholdColor.range().map((c, i) => {
      const dom = [30, 70];
      let label;
      if (i === 0) label = `< ${dom[0]}`;
      else if (i === dom.length) label = `≥ ${dom[dom.length - 1]}`;
      else label = `${dom[i - 1]} – ${dom[i]}`;
      return { color: c, size: thresholdSize.range()[i], label };
    });
  }

  legendItems.forEach((item, i) => {
    const ly = 18 + i * 20;
    const r = Math.sqrt(item.size / Math.PI);
    lg.append("circle")
      .attr("cx", 5)
      .attr("cy", ly)
      .attr("r", r)
      .attr("fill", item.color)
      .attr("opacity", 0.7);
    lg.append("text")
      .attr("x", 18)
      .attr("y", ly)
      .attr("dy", "0.35em")
      .attr("font-size", "10px")
      .text(item.label);
  });
});
