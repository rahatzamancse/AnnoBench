const width = 500;
const height = 160;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 80)
  .attr("height", height + padding * 2 + 50);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 70},${padding + 10})`);

(async () => {
  const barley = await d3.json("../../data/barley.json");

  const byVariety = d3.groups(barley, d => d.variety);
  const summary = byVariety.map(([variety, values]) => {
    const yields = values.map(d => d.yield);
    const mean = d3.mean(yields);
    const stdev = d3.deviation(yields);
    const n = yields.length;
    const stderr = stdev / Math.sqrt(n);
    const sorted = [...yields].sort(d3.ascending);
    const ci0 = mean - 1.96 * stderr;
    const ci1 = mean + 1.96 * stderr;
    return { variety, mean, stdev, stderr, ci0, ci1 };
  });

  summary.sort((a, b) => d3.descending(a.mean, b.mean));

  const allLow = d3.min(summary, d => d.mean - d.stdev);
  const allHigh = d3.max(summary, d => d.mean + d.stdev);

  const yscale = d3.scaleBand()
    .domain(summary.map(d => d.variety))
    .range([0, height])
    .padding(0.1);

  const xscale = d3.scaleLinear()
    .domain([allLow, allHigh]).nice()
    .range([0, width]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xscale));

  g.append("text")
    .attr("x", width / 2).attr("y", height + 35)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("Barley Yield");

  g.append("g")
    .call(d3.axisLeft(yscale));

  g.selectAll(".error-line")
    .data(summary)
    .join("line")
    .attr("x1", d => xscale(d.ci0))
    .attr("x2", d => xscale(d.ci1))
    .attr("y1", d => yscale(d.variety) + yscale.bandwidth() / 2)
    .attr("y2", d => yscale(d.variety) + yscale.bandwidth() / 2)
    .attr("stroke", "black")
    .attr("stroke-width", 1);

  g.selectAll(".mean-dot")
    .data(summary)
    .join("circle")
    .attr("cx", d => xscale(d.mean))
    .attr("cy", d => yscale(d.variety) + yscale.bandwidth() / 2)
    .attr("r", Math.sqrt(40 / Math.PI))
    .attr("fill", "black");
})();
