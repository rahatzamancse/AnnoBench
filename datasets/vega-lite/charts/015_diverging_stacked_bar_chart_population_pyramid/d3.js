const padding = 5;
const width = 300;
const height = 200;
const margin = { top: 30, right: 20, bottom: 40, left: 40 };

(async () => {
  const raw = await d3.json("../../data/population.json");

  const filtered = raw.filter(d => d.year === 2000);
  const withGender = filtered.map(d => ({
    ...d,
    gender: d.sex === 2 ? "Female" : "Male",
    signed_people: d.sex === 2 ? -d.people : d.people
  }));

  const rolled = d3.rollups(withGender, v => d3.sum(v, d => d.signed_people), d => d.age, d => d.gender);
  const data = rolled.flatMap(([age, genders]) =>
    genders.map(([gender, sum]) => ({ age, gender, sum_signed_people: sum }))
  ).filter(d => d.sum_signed_people != null && isFinite(d.sum_signed_people));

  const ageDomain = [...new Set(withGender.map(d => d.age))].sort((a, b) => b - a);

  const stacked = [];
  const ageGroups = d3.groups(data, d => d.age);
  ageGroups.forEach(([age, items]) => {
    items.sort((a, b) => a.gender.localeCompare(b.gender));
    let pos = 0, neg = 0;
    items.forEach(d => {
      const start = d.sum_signed_people >= 0 ? pos : neg;
      const end = start + d.sum_signed_people;
      if (d.sum_signed_people >= 0) pos = end; else neg = end;
      stacked.push({ ...d, start, end });
    });
  });

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear()
    .domain([d3.min(stacked, d => d.start), d3.max(stacked, d => d.end)]).nice()
    .range([0, width]);

  const y = d3.scaleBand()
    .domain(ageDomain)
    .range([0, height])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const color = d3.scaleOrdinal()
    .domain(["Female", "Male"])
    .range(["#675193", "#ca8861"]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickFormat(d3.format("~s")));

  g.append("g")
    .attr("transform", `translate(0,${height + 5})`)
    .append("text")
    .attr("x", width / 2)
    .attr("y", 28)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("population");

  g.selectAll("rect")
    .data(stacked)
    .join("rect")
    .attr("x", d => x(Math.min(d.start, d.end)))
    .attr("width", d => Math.abs(x(d.end) - x(d.start)))
    .attr("y", d => y(d.age))
    .attr("height", y.bandwidth())
    .attr("fill", d => color(d.gender));

  const legend = g.append("g")
    .attr("transform", `translate(${width / 2 - 80}, -20)`);

  ["Female", "Male"].forEach((label, i) => {
    const lg = legend.append("g")
      .attr("transform", `translate(${i * 90}, 0)`);
    lg.append("rect")
      .attr("width", 12)
      .attr("height", 12)
      .attr("fill", color(label));
    lg.append("text")
      .attr("x", 16)
      .attr("y", 10)
      .attr("font-size", "11px")
      .text(label);
  });
})();
