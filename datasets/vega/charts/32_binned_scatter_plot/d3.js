const width = 200;
const height = 200;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 100)
  .attr("height", height + padding * 2 + 60);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 40},${padding + 10})`);

(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null && d.Miles_per_Gallon != null && d.Acceleration != null);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Horsepower)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Miles_per_Gallon)]).nice()
    .range([height, 0]);

  const hpExtent = d3.extent(data, d => d.Horsepower);
  const mpgExtent = d3.extent(data, d => d.Miles_per_Gallon);

  const hpBin = d3.bin().domain(hpExtent).thresholds(10);
  const mpgBin = d3.bin().domain(mpgExtent).thresholds(10);

  const hpBins = hpBin(data.map(d => d.Horsepower));
  const mpgBins = mpgBin(data.map(d => d.Miles_per_Gallon));

  const hpThresholds = hpBins.map(b => [b.x0, b.x1]);
  const mpgThresholds = mpgBins.map(b => [b.x0, b.x1]);

  const summary = [];
  hpThresholds.forEach(([hp0, hp1]) => {
    mpgThresholds.forEach(([mpg0, mpg1]) => {
      const count = data.filter(d =>
        d.Horsepower >= hp0 && d.Horsepower < hp1 &&
        d.Miles_per_Gallon >= mpg0 && d.Miles_per_Gallon < mpg1
      ).length;
      if (count > 0) {
        summary.push({ hp0, hp1, mpg0, mpg1, count });
      }
    });
  });

  const maxCount = d3.max(summary, d => d.count);
  const size = d3.scaleLinear()
    .domain([0, maxCount])
    .range([0, 360]);

  g.append("g").attr("class", "grid")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5).tickSize(-height).tickFormat(() => ""))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  g.append("g").attr("class", "grid")
    .call(d3.axisLeft(y).tickSize(-width).tickFormat(() => ""))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5))
    .call(g => g.select(".domain").remove());

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.select(".domain").remove());

  g.append("text")
    .attr("x", width / 2).attr("y", height + 35)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("Horsepower");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -30)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("Miles_per_Gallon");

  g.selectAll(".bin-circle")
    .data(summary)
    .join("circle")
    .attr("cx", d => x((d.hp0 + d.hp1) / 2))
    .attr("cy", d => y((d.mpg0 + d.mpg1) / 2))
    .attr("r", d => Math.sqrt(size(d.count) / Math.PI))
    .attr("fill", "#4682b4");

  const legendG = svg.append("g")
    .attr("transform", `translate(${width + 55 + padding}, ${padding + 10})`);

  legendG.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Count");

  const legendVals = [5, 10, 20, maxCount];
  legendVals.filter(v => v <= maxCount).forEach((v, i) => {
    const r = Math.sqrt(size(v) / Math.PI);
    legendG.append("circle")
      .attr("cx", 10)
      .attr("cy", 25 + i * 25)
      .attr("r", r)
      .attr("fill", "#4682b4");

    legendG.append("text")
      .attr("x", 25)
      .attr("y", 25 + i * 25 + 4)
      .attr("font-size", "10px")
      .text(v);
  });
})();
