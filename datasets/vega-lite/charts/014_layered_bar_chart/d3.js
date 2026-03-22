const padding = 5;
const height = 300;
const xStep = 17;
const margin = { top: 10, right: 120, bottom: 40, left: 60 };

(async () => {
  const raw = await d3.json("../../data/population.json");

  const filtered = raw.filter(d => d.year === 2000);
  const withGender = filtered.map(d => ({
    ...d,
    gender: d.sex === 2 ? "Female" : "Male"
  }));

  const rolled = d3.rollups(withGender, v => d3.sum(v, d => d.people), d => d.age, d => d.gender);
  const data = rolled.flatMap(([age, genders]) =>
    genders.map(([gender, sum_people]) => ({ age, gender, sum_people }))
  ).filter(d => d.sum_people != null && isFinite(d.sum_people));

  const ageDomain = [...new Set(data.map(d => d.age))].sort((a, b) => a - b);
  const width = ageDomain.length * xStep;

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(ageDomain)
    .range([0, width])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.sum_people)]).nice()
    .range([height, 0]);

  const color = d3.scaleOrdinal()
    .domain(["Female", "Male"])
    .range(["#675193", "#ca8861"]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickSizeOuter(0))
    .call(g => g.select(".domain").remove())
    .selectAll("text")
    .attr("text-anchor", "end")
    .attr("transform", "rotate(-90)")
    .attr("dx", "-0.5em")
    .attr("dy", "-0.5em");

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .append("text")
    .attr("x", width / 2)
    .attr("y", 35)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("age");

  const yAxis = g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)));

  yAxis.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -45)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("population");

  g.append("g")
    .selectAll("line")
    .data(y.ticks(Math.ceil(height / 40)))
    .join("line")
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", d => y(d))
    .attr("y2", d => y(d))
    .attr("stroke", "#ddd")
    .attr("stroke-width", 1);

  g.selectAll("rect")
    .data(data)
    .join("rect")
    .attr("x", d => x(d.age))
    .attr("y", d => y(d.sum_people))
    .attr("width", x.bandwidth())
    .attr("height", d => height - y(d.sum_people))
    .attr("fill", d => color(d.gender))
    .attr("opacity", 0.7);

  const legend = svg.append("g")
    .attr("transform", `translate(${width + margin.left + 15}, ${margin.top})`);

  legend.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("gender");

  ["Female", "Male"].forEach((label, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0, ${15 + i * 18})`);
    row.append("rect")
      .attr("width", 12)
      .attr("height", 12)
      .attr("fill", color(label))
      .attr("opacity", 0.7);
    row.append("text")
      .attr("x", 16)
      .attr("y", 10)
      .attr("font-size", "11px")
      .text(label);
  });
})();
