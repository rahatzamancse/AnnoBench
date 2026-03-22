(async () => {
  const raw = await d3.json("../../data/penguins.json");
  const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];
  const valid = raw.filter(d => d["Body Mass (g)"] != null && isFinite(d["Body Mass (g)"]));

  const speciesNames = [...new Set(valid.map(d => d.Species))].sort();
  const colorScale = d3.scaleOrdinal().domain(speciesNames).range(categoryColors);

  const boxData = [];
  const outlierData = [];

  speciesNames.forEach(sp => {
    const vals = valid.filter(d => d.Species === sp).map(d => d["Body Mass (g)"]).sort(d3.ascending);
    const q1 = d3.quantile(vals, 0.25);
    const q3 = d3.quantile(vals, 0.75);
    const median = d3.quantile(vals, 0.5);
    const iqr = q3 - q1;
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;
    const inRange = vals.filter(v => v >= lowerFence && v <= upperFence);
    const whiskerLower = d3.min(inRange);
    const whiskerUpper = d3.max(inRange);

    boxData.push({Species: sp, q1, q3, median, whiskerLower, whiskerUpper, min: d3.min(vals), max: d3.max(vals)});
    vals.filter(v => v < lowerFence || v > upperFence).forEach(v => {
      outlierData.push({Species: sp, value: v});
    });
  });

  const xStep = 20;
  const heightVal = 300;
  const n = speciesNames.length;
  const widthVal = xStep * n;
  const margin = {top: 10, right: 20, bottom: 50, left: 55};

  const svg = d3.select("body").append("svg")
    .attr("width", widthVal + margin.left + margin.right)
    .attr("height", heightVal + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const allVals = [
    ...boxData.flatMap(d => [d.whiskerLower, d.whiskerUpper]),
    ...outlierData.map(d => d.value)
  ];

  const x = d3.scaleBand()
    .domain(speciesNames)
    .range([0, widthVal])
    .paddingInner(0)
    .paddingOuter(0);

  const y = d3.scaleLinear()
    .domain(d3.extent(allVals)).nice()
    .range([heightVal, 0]);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(heightVal / 40)).tickSize(-widthVal).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const boxWidth = 14;
  const cx = d => x(d.Species) + x.bandwidth() / 2;

  g.selectAll(".outlier")
    .data(outlierData)
    .join("circle")
    .attr("fill", "transparent")
    .attr("stroke", d => colorScale(d.Species))
    .attr("opacity", 0.7)
    .attr("cx", d => x(d.Species) + x.bandwidth() / 2)
    .attr("cy", d => y(d.value))
    .attr("r", Math.sqrt(20 / Math.PI));

  g.selectAll(".whisker-lower")
    .data(boxData)
    .join("line")
    .attr("stroke", "black")
    .attr("x1", d => cx(d)).attr("x2", d => cx(d))
    .attr("y1", d => y(d.whiskerLower)).attr("y2", d => y(d.q1));

  g.selectAll(".whisker-upper")
    .data(boxData)
    .join("line")
    .attr("stroke", "black")
    .attr("x1", d => cx(d)).attr("x2", d => cx(d))
    .attr("y1", d => y(d.q3)).attr("y2", d => y(d.whiskerUpper));

  g.selectAll(".box")
    .data(boxData)
    .join("rect")
    .attr("fill", d => colorScale(d.Species))
    .attr("x", d => cx(d) - boxWidth / 2)
    .attr("y", d => y(d.q3))
    .attr("width", boxWidth)
    .attr("height", d => y(d.q1) - y(d.q3));

  g.selectAll(".median")
    .data(boxData)
    .join("rect")
    .attr("fill", d => d.q1 >= d.q3 ? colorScale(d.Species) : "white")
    .attr("opacity", 0.7)
    .attr("x", d => cx(d) - boxWidth / 2)
    .attr("y", d => y(d.median) - 0.5)
    .attr("width", boxWidth)
    .attr("height", 1);

  g.append("g")
    .attr("transform", `translate(0,${heightVal})`)
    .call(d3.axisBottom(x))
    .call(g => g.selectAll("text")
      .attr("text-anchor", "end")
      .attr("transform", "rotate(-90)")
      .attr("dx", "-0.5em")
      .attr("dy", "-0.5em")
      .style("font-size", "11px"))
    .append("text")
    .attr("x", widthVal / 2).attr("y", 45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Species");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(heightVal / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -heightVal / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Body Mass (g)");
})();
