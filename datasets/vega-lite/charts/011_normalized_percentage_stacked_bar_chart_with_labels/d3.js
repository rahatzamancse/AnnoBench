(async () => {
  const raw = await d3.json("../../data/population.json");

  const filtered = raw.filter(d => d.year === 2000);
  const withGender = filtered.map(d => ({
    ...d,
    gender: d.sex === 2 ? "Female" : "Male"
  }));

  const agg = d3.rollup(withGender,
    v => d3.sum(v, d => d.people),
    d => d.age,
    d => d.gender
  );

  const ages = [...new Set(withGender.map(d => d.age))].sort((a, b) => a - b);
  const genders = ["Female", "Male"];

  const stackItems = [];
  ages.forEach(age => {
    const genderMap = agg.get(age) || new Map();
    const total = d3.sum(genders, g => genderMap.get(g) || 0);
    let cumStart = 0;
    genders.forEach(gen => {
      const val = genderMap.get(gen) || 0;
      const frac = val / total;
      stackItems.push({
        age, gender: gen, sum_people: val,
        start: cumStart, end: cumStart + frac
      });
      cumStart += frac;
    });
  });

  const width = 300;
  const step = 17;
  const paddingInner = 0.1;
  const paddingOuter = 0.05;
  const n = ages.length;
  const height = step * (n - paddingInner + 2 * paddingOuter);
  const margin = {top: 10, right: 100, bottom: 40, left: 40};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([0, 1]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(ages)
    .range([0, height])
    .paddingInner(paddingInner)
    .paddingOuter(paddingOuter);

  const color = d3.scaleOrdinal()
    .domain(genders)
    .range(["#675193", "#ca8861"]);

  g.append("g")
    .call(d3.axisBottom(x)
      .ticks(Math.ceil(width / 40))
      .tickSize(-height)
      .tickFormat(() => ""))
    .attr("transform", `translate(0,${height})`)
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line")
      .attr("stroke", "#ddd")
      .attr("transform", `translate(0,${-height})`));

  g.selectAll(".bar")
    .data(stackItems)
    .join("rect")
    .attr("x", d => x(d.start))
    .attr("y", d => y(d.age))
    .attr("width", d => x(d.end) - x(d.start))
    .attr("height", y.bandwidth())
    .attr("fill", d => color(d.gender));

  g.selectAll(".label")
    .data(stackItems)
    .join("text")
    .attr("x", d => x((d.start + d.end) / 2))
    .attr("y", d => y(d.age) + y.bandwidth() / 2)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "central")
    .attr("fill", "white")
    .attr("opacity", 0.9)
    .style("font-size", "11px")
    .text(d => d.sum_people);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x)
      .ticks(Math.ceil(width / 40))
      .tickFormat(d3.format(".0%")))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("population");

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -28)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("age");

  const legend = svg.append("g")
    .attr("transform", `translate(${width + margin.left + 10},${margin.top})`);

  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("gender");

  genders.forEach((gen, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0,${15 + i * 18})`);
    row.append("rect")
      .attr("width", 15).attr("height", 15)
      .attr("fill", color(gen));
    row.append("text")
      .attr("x", 20).attr("y", 12)
      .attr("font-size", "11px")
      .text(gen);
  });
})();
