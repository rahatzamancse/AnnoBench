(async () => {
  const width = 500;
  const height = 380;
  const padding = 5;
  const margin = { top: 35, right: 130, bottom: 30, left: padding };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const categories = [
    "coffee","drinks","bubbletea","vietnamese","thai","chinese","japanese",
    "korean","mideastern","indian","burgers","pizza","american","breakfast",
    "bakeries","seafood","hawaiian","veg","latin"
  ];
  const names = [
    "Coffee","Pubs, Lounges","Bubble Tea, Juice","Vietnamese","Thai","Chinese",
    "Japanese","Korean","Middle Eastern","Indian, Pakistani","Pizza","Burgers",
    "American","Breakfast, Brunch","Bakeries","Seafood","Hawaiian",
    "Vegetarian, Vegan","Mexican, Latin American"
  ];
  const colors = [
    "#7f7f7f","#7f7f7f","#7f7f7f","#1f77b4","#1f77b4","#1f77b4","#1f77b4",
    "#1f77b4","#2ca02c","#2ca02c","#ff7f0e","#ff7f0e","#ff7f0e","#8c564b",
    "#8c564b","#e377c2","#e377c2","#bcbd22","#17becf"
  ];
  const annotations = [
    {name: "Boat St.", align: "left", lat: 47.651600},
    {name: "40th St.", align: "center", lat: 47.655363},
    {name: "42nd St.", align: "center", lat: 47.658400},
    {name: "45th St.", align: "center", lat: 47.661400},
    {name: "50th St.", align: "center", lat: 47.664924},
    {name: "55th St.", align: "center", lat: 47.668519}
  ];

  const source = await d3.json("../../data/udistrict.json");

  const colorScale = d3.scaleOrdinal().domain(categories).range(colors);
  const nameScale = d3.scaleOrdinal().domain(categories).range(names);

  const xScale = d3.scaleLinear()
    .domain(d3.extent(source, d => d.lat))
    .range([0, width]);

  const yScale = d3.scaleBand()
    .domain(categories)
    .range([0, height])
    .padding(0);

  const bandH = yScale.bandwidth();
  const size = 2.3;
  const domainMax = 5000;
  const bw = 0.0005;

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 22)
    .attr("font-family", "Ideal Sans, Avenir Next, Helvetica")
    .attr("font-weight", 500)
    .attr("font-size", 17)
    .text("A Mile-Long Global Food Market: Mapping Cuisine from \u201CThe Ave\u201D");

  function gaussianKDE(data, steps, extent, bandwidth) {
    const [lo, hi] = extent;
    const n = data.length;
    const result = [];
    for (let i = 0; i < steps; i++) {
      const xVal = lo + (hi - lo) * i / (steps - 1);
      let sum = 0;
      for (let j = 0; j < n; j++) {
        const u = (xVal - data[j]) / bandwidth;
        sum += Math.exp(-0.5 * u * u) / Math.sqrt(2 * Math.PI);
      }
      result.push({ value: xVal, density: sum / (n * bandwidth) });
    }
    return result;
  }

  const grouped = d3.group(source, d => d.key);
  const xExtent = xScale.domain();

  annotations.forEach(a => {
    const px = Math.round(xScale(a.lat)) + 0.5;
    g.append("line")
      .attr("x1", px).attr("y1", 0)
      .attr("x2", px).attr("y2", height + 6)
      .attr("stroke", "#ddd")
      .attr("stroke-dasharray", "3,2");
  });

  annotations.forEach(a => {
    g.append("text")
      .attr("x", xScale(a.lat) + (a.align === "left" ? -1 : 0))
      .attr("y", height + 6)
      .attr("text-anchor", a.align === "left" ? "start" : a.align === "right" ? "end" : "middle")
      .attr("dominant-baseline", "hanging")
      .attr("font-style", "italic")
      .attr("font-family", "Ideal Sans, Avenir Next, Helvetica")
      .attr("font-size", 12)
      .text(a.name);
  });

  categories.forEach(cat => {
    const catData = grouped.get(cat);
    if (!catData) return;

    const lats = catData.map(d => d.lat);
    const count = lats.length;
    const density = gaussianKDE(lats, 200, xExtent, bw);

    const yInner = d3.scaleLinear()
      .domain([0, domainMax])
      .range([bandH, -size * bandH]);

    const areaGen = d3.area()
      .x(d => xScale(d.value))
      .y0(yInner(0))
      .y1(d => yInner(count * d.density));

    const rowG = g.append("g")
      .attr("transform", `translate(0,${yScale(cat)})`);

    rowG.append("path")
      .datum(density)
      .attr("d", areaGen)
      .attr("fill", colorScale(cat))
      .attr("fill-opacity", 0.7)
      .attr("stroke", "white")
      .attr("stroke-width", 1);

    rowG.append("line")
      .attr("x1", 0).attr("y1", bandH - 0.5)
      .attr("x2", width).attr("y2", bandH - 0.5)
      .attr("stroke", "#aaa")
      .attr("stroke-width", 0.25);
  });

  const labelGroup = g.append("g")
    .attr("transform", `translate(${width},0)`);

  categories.forEach(cat => {
    labelGroup.append("text")
      .attr("x", 2)
      .attr("y", yScale(cat) + bandH + 2)
      .attr("dominant-baseline", "auto")
      .attr("font-family", "Ideal Sans, Avenir Next, Helvetica")
      .attr("font-size", 12)
      .text(nameScale(cat));
  });
})();
