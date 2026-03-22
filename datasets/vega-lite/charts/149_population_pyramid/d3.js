const svg = d3.select("body").append("svg");

const padding = 5;
const barWidth = 300;
const centerWidth = 20;
const yStep = 20;

svg.style("background", "white");

(async () => {
  const rawData = await d3.json("../../data/population.json");
  const filtered = rawData.filter(d => d.year === 2000);
  const withGender = filtered.map(d => ({
    ...d,
    gender: d.sex === 2 ? "Female" : "Male"
  }));

  const ages = [...new Set(withGender.map(d => d.age))].sort((a, b) => b - a);
  const chartHeight = ages.length * yStep;

  svg.attr("width", barWidth * 2 + centerWidth + padding * 2)
    .attr("height", chartHeight + 60 + padding * 2);

  const g = svg.append("g").attr("transform", `translate(${padding},${padding + 20})`);

  const femaleData = d3.rollup(
    withGender.filter(d => d.gender === "Female"),
    v => d3.sum(v, d => d.people),
    d => d.age
  );
  const maleData = d3.rollup(
    withGender.filter(d => d.gender === "Male"),
    v => d3.sum(v, d => d.people),
    d => d.age
  );

  const maxPop = Math.max(
    d3.max([...femaleData.values()]),
    d3.max([...maleData.values()])
  );

  const yScale = d3.scaleBand()
    .domain(ages)
    .range([0, chartHeight])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const femaleXScale = d3.scaleLinear()
    .domain([0, maxPop])
    .range([barWidth, 0])
    .nice();

  const maleXScale = d3.scaleLinear()
    .domain([0, maxPop])
    .range([0, barWidth])
    .nice();

  // Female title
  g.append("text")
    .attr("x", barWidth / 2)
    .attr("y", -8)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Female");

  // Male title
  g.append("text")
    .attr("x", barWidth + centerWidth + barWidth / 2)
    .attr("y", -8)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Male");

  // Female bars
  const femaleG = g.append("g");
  ages.forEach(age => {
    const pop = femaleData.get(age) || 0;
    femaleG.append("rect")
      .attr("x", femaleXScale(pop))
      .attr("y", yScale(age))
      .attr("width", barWidth - femaleXScale(pop))
      .attr("height", yScale.bandwidth())
      .attr("fill", "#675193");
  });

  femaleG.append("g")
    .attr("transform", `translate(0,${chartHeight})`)
    .call(d3.axisBottom(femaleXScale).tickFormat(d3.format("~s")).ticks(8));

  femaleG.append("text")
    .attr("x", barWidth / 2)
    .attr("y", chartHeight + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("population");

  // Center age labels
  const centerG = g.append("g").attr("transform", `translate(${barWidth},0)`);
  ages.forEach(age => {
    centerG.append("text")
      .attr("x", centerWidth / 2)
      .attr("y", yScale(age) + yScale.bandwidth() / 2)
      .attr("text-anchor", "middle")
      .attr("dy", "0.35em")
      .attr("font-size", "10px")
      .text(age);
  });

  // Male bars
  const maleG = g.append("g").attr("transform", `translate(${barWidth + centerWidth},0)`);
  ages.forEach(age => {
    const pop = maleData.get(age) || 0;
    maleG.append("rect")
      .attr("x", 0)
      .attr("y", yScale(age))
      .attr("width", maleXScale(pop))
      .attr("height", yScale.bandwidth())
      .attr("fill", "#ca8861");
  });

  maleG.append("g")
    .attr("transform", `translate(0,${chartHeight})`)
    .call(d3.axisBottom(maleXScale).tickFormat(d3.format("~s")).ticks(8));

  maleG.append("text")
    .attr("x", barWidth / 2)
    .attr("y", chartHeight + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("population");
})();
