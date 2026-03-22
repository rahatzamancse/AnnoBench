(async () => {
  const population = await d3.json("../../data/population.json");

  const year = 2000;
  const chartWidth = 300;
  const chartPad = 20;
  const totalWidth = 2 * chartWidth + chartPad;
  const height = 400;
  const margin = { top: 10, right: 10, bottom: 40, left: 10 };

  const popYear = population.filter(d => d.year === year);
  const males = popYear.filter(d => d.sex === 1);
  const females = popYear.filter(d => d.sex === 2);
  const ageGroups = [...new Set(population.map(d => d.age))].sort((a, b) => a - b);
  const maxPop = d3.max(population, d => d.people);

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const y = d3.scaleBand()
    .domain(ageGroups)
    .range([height, 0]);

  const colorScale = d3.scaleOrdinal()
    .domain([1, 2])
    .range(["#d5855a", "#6c4e97"]);

  // Center age labels
  g.selectAll(".age-label")
    .data(ageGroups)
    .join("text")
    .attr("x", chartWidth + chartPad / 2)
    .attr("y", d => y(d) + y.bandwidth() / 2)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "middle")
    .attr("font-size", "10px")
    .text(d => d);

  // Female side (left, reversed x-axis)
  const xFemale = d3.scaleLinear()
    .domain([0, maxPop])
    .nice()
    .range([chartWidth, 0]);

  const femaleAxisG = g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xFemale).tickFormat(d3.format("~s")));

  femaleAxisG.append("text")
    .attr("x", chartWidth / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .text("Females");

  g.selectAll(".female-bar")
    .data(females)
    .join("rect")
    .attr("class", "female-bar")
    .attr("x", d => xFemale(d.people))
    .attr("width", d => chartWidth - xFemale(d.people))
    .attr("y", d => y(d.age))
    .attr("height", y.bandwidth() - 1)
    .attr("fill", colorScale(2))
    .attr("fill-opacity", 0.6);

  // Male side (right)
  const maleG = g.append("g")
    .attr("transform", `translate(${chartWidth + chartPad},0)`);

  const xMale = d3.scaleLinear()
    .domain([0, maxPop])
    .nice()
    .range([0, chartWidth]);

  const maleAxisG = maleG.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xMale).tickFormat(d3.format("~s")));

  maleAxisG.append("text")
    .attr("x", chartWidth / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .text("Males");

  maleG.selectAll("rect")
    .data(males)
    .join("rect")
    .attr("x", 0)
    .attr("width", d => xMale(d.people))
    .attr("y", d => y(d.age))
    .attr("height", y.bandwidth() - 1)
    .attr("fill", colorScale(1))
    .attr("fill-opacity", 0.6);
})();
