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

  const stackData = ages.map(age => {
    const genderMap = agg.get(age) || new Map();
    const total = d3.sum(genders, g => genderMap.get(g) || 0);
    const row = {age};
    genders.forEach(g => { row[g] = (genderMap.get(g) || 0) / total; });
    return row;
  });

  const stack = d3.stack()
    .keys([...genders].reverse())
    .order(d3.stackOrderNone)
    .offset(d3.stackOffsetNone);

  const series = stack(stackData);

  const step = 17;
  const paddingInner = 0.1;
  const paddingOuter = 0.05;
  const n = ages.length;
  const width = step * (n - paddingInner + 2 * paddingOuter);
  const height = 300;
  const margin = {top: 10, right: 100, bottom: 50, left: 45};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(ages)
    .range([0, width])
    .paddingInner(paddingInner)
    .paddingOuter(paddingOuter);

  const y = d3.scaleLinear()
    .domain([0, 1]).nice()
    .range([height, 0]);

  const color = d3.scaleOrdinal()
    .domain(genders)
    .range(["#675193", "#ca8861"]);

  g.append("g")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickSize(-width)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".series")
    .data(series)
    .join("g")
    .attr("fill", d => color(d.key))
    .selectAll("rect")
    .data(d => d)
    .join("rect")
    .attr("x", d => x(d.data.age))
    .attr("y", d => y(d[1]))
    .attr("height", d => y(d[0]) - y(d[1]))
    .attr("width", x.bandwidth());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickSizeOuter(0))
    .call(g => g.selectAll("text")
      .attr("text-anchor", "end")
      .attr("transform", "rotate(-90)")
      .attr("dx", "-0.6em")
      .attr("dy", "-0.5em")
      .style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 45)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("age");

  g.append("g")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickFormat(d3.format(".0%")))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -35)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("population");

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
