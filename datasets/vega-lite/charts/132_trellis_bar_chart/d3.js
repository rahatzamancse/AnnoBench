(async () => {
  const raw = await d3.json("../../data/population.json");

  const filtered = raw.filter(d => d.year === 2000);
  filtered.forEach(d => { d.gender = d.sex === 2 ? "Female" : "Male"; });

  const agg = d3.rollup(filtered,
    v => d3.sum(v, d => d.people),
    d => d.gender, d => d.age
  );

  const genders = ["Female", "Male"];
  const ages = [...new Set(filtered.map(d => d.age))].sort((a, b) => a - b);

  const data = [];
  genders.forEach(gender => {
    ages.forEach(age => {
      data.push({ gender, age, sum_people: agg.get(gender)?.get(age) || 0 });
    });
  });

  const xStep = 17;
  const childWidth = d3.scaleBand().domain(ages).paddingInner(0.1).paddingOuter(0.05)
    .range([0, ages.length * xStep]).range()[1];
  const childHeight = 300;
  const margin = { top: 20, right: 130, bottom: 50, left: 80 };
  const padding = 20;

  const totalWidth = margin.left + childWidth + margin.right;
  const totalHeight = margin.top + genders.length * childHeight + (genders.length - 1) * padding + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  const x = d3.scaleBand()
    .domain(ages)
    .range([0, childWidth])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.sum_people)]).nice()
    .range([childHeight, 0]);

  const color = d3.scaleOrdinal()
    .domain(genders)
    .range(["#675193", "#ca8861"]);

  svg.append("text")
    .attr("transform", `translate(${12},${margin.top + genders.length * (childHeight + padding) / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("gender");

  genders.forEach((gender, i) => {
    const yOff = margin.top + i * (childHeight + padding);
    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${yOff})`);

    g.append("rect")
      .attr("width", childWidth).attr("height", childHeight)
      .attr("fill", "none").attr("stroke", "#ddd");

    g.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)).tickSize(-childWidth).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    const facetData = data.filter(d => d.gender === gender);
    g.selectAll(".bar")
      .data(facetData)
      .join("rect")
      .attr("x", d => x(d.age))
      .attr("y", d => y(d.sum_people))
      .attr("width", x.bandwidth())
      .attr("height", d => childHeight - y(d.sum_people))
      .attr("fill", color(gender));

    svg.append("text")
      .attr("x", margin.left - 55)
      .attr("y", yOff + childHeight / 2)
      .attr("text-anchor", "middle")
      .attr("font-size", "11px")
      .text(gender);

    if (i === 0) {
      g.append("g")
        .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)))
        .call(g => g.selectAll("text").style("font-size", "10px"))
        .append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -childHeight / 2).attr("y", -40)
        .attr("fill", "black").attr("text-anchor", "middle")
        .style("font-size", "11px").text("population");
    } else {
      g.append("g")
        .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)))
        .call(g => g.selectAll("text").style("font-size", "10px"));
    }
  });

  const lastY = margin.top + (genders.length - 1) * (childHeight + padding);
  svg.append("g")
    .attr("transform", `translate(${margin.left},${lastY + childHeight})`)
    .call(d3.axisBottom(x))
    .call(g => g.selectAll("text")
      .attr("text-anchor", "end")
      .attr("transform", "rotate(-90)")
      .attr("dx", "-0.5em").attr("dy", "-0.5em")
      .style("font-size", "10px"))
    .append("text")
    .attr("x", childWidth / 2).attr("y", 45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("age");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + childWidth + 15},${margin.top})`);
  legend.append("text").attr("font-weight", "bold").attr("font-size", "11px").text("gender");
  genders.forEach((g, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${18 + i * 18})`);
    row.append("rect").attr("width", 15).attr("height", 15).attr("fill", color(g));
    row.append("text").attr("x", 20).attr("y", 12).attr("font-size", "10px").text(g);
  });
})();
