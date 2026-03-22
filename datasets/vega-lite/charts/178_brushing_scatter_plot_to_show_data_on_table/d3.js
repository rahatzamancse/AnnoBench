const svg = d3.select("body").append("svg")
  .attr("width", 600)
  .attr("height", 450)
  .style("background", "white");

(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null && d.Miles_per_Gallon != null && isFinite(+d.Horsepower) && isFinite(+d.Miles_per_Gallon));

  const scatterWidth = 300, scatterHeight = 300;
  const margin = { top: 10, right: 20, bottom: 40, left: 50 };
  const padding = 5;

  const gScatter = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + margin.top})`);

  const cylinders = [...new Set(data.map(d => d.Cylinders))].sort((a, b) => a - b);
  const color = d3.scaleOrdinal().domain(cylinders).range(d3.schemeTableau10);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Horsepower)]).nice()
    .range([0, scatterWidth]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Miles_per_Gallon)]).nice()
    .range([scatterHeight, 0]);

  gScatter.append("g").attr("transform", `translate(0,${scatterHeight})`).call(d3.axisBottom(x).ticks(scatterWidth / 40));
  gScatter.append("g").call(d3.axisLeft(y).ticks(scatterHeight / 40));

  gScatter.append("text").attr("x", scatterWidth / 2).attr("y", scatterHeight + 35).attr("text-anchor", "middle").attr("font-size", 11).text("Horsepower");
  gScatter.append("text").attr("transform", "rotate(-90)").attr("x", -scatterHeight / 2).attr("y", -40).attr("text-anchor", "middle").attr("font-size", 11).text("Miles_per_Gallon");

  gScatter.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d.Horsepower))
    .attr("cy", d => y(+d.Miles_per_Gallon))
    .attr("r", 3)
    .attr("fill", "transparent")
    .attr("stroke", d => color(d.Cylinders))
    .attr("opacity", 0.7);

  const tableData = raw.filter(d => d.Horsepower != null && d.Miles_per_Gallon != null).slice(0, 19);
  const tableX = scatterWidth + margin.left + margin.right + 40;

  const columns = [
    { label: "Horsepower", field: "Horsepower", x: 0 },
    { label: "MPG", field: "Miles_per_Gallon", x: 70 },
    { label: "Origin", field: "Origin", x: 140 }
  ];

  const gTable = svg.append("g").attr("transform", `translate(${padding + tableX},${padding + margin.top})`);

  columns.forEach(col => {
    gTable.append("text").attr("x", col.x + 25).attr("y", -5).attr("text-anchor", "middle").attr("font-size", 11).attr("font-weight", "bold").text(col.label);
  });

  tableData.forEach((d, i) => {
    columns.forEach(col => {
      gTable.append("text")
        .attr("x", col.x + 25)
        .attr("y", i * 20 + 10)
        .attr("text-anchor", "middle")
        .attr("font-size", 10)
        .text(d[col.field]);
    });
  });

  const legend = svg.append("g").attr("transform", `translate(${padding + margin.left + scatterWidth + 10},${padding + margin.top})`);
  legend.append("text").attr("font-size", 11).attr("font-weight", "bold").text("Cylinders");
  cylinders.forEach((c, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${15 + i * 18})`);
    row.append("circle").attr("r", 4).attr("cx", 5).attr("cy", 0).attr("fill", "transparent").attr("stroke", color(c)).attr("opacity", 0.7);
    row.append("text").attr("x", 15).attr("y", 4).attr("font-size", 10).text(c);
  });
})();
