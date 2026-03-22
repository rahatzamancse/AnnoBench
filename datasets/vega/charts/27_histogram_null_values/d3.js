(async () => {
  const rawData = await d3.json("../../data/movies.json");

  const width = 400;
  const height = 200;
  const padding = 5;
  const margin = { top: padding, right: padding, bottom: 30, left: 45 };
  const maxbins = 10;
  const nullGap = 10;

  const validData = rawData.filter(d => d["IMDB Rating"] != null);
  const nullData = rawData.filter(d => d["IMDB Rating"] == null);
  const nullCount = nullData.length;

  const ratings = validData.map(d => d["IMDB Rating"]);
  const ext = d3.extent(ratings);

  const binner = d3.bin()
    .value(d => d["IMDB Rating"])
    .domain(ext)
    .thresholds(maxbins);
  const bins = binner(validData);

  const binCount = bins.length;
  const barStep = (width - nullGap) / (1 + binCount);
  const binsStart = bins[0].x0;
  const binsStop = bins[bins.length - 1].x1;

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const maxCount = Math.max(d3.max(bins, d => d.length), nullCount);

  const y = d3.scaleLinear()
    .domain([0, maxCount])
    .nice()
    .range([height, 0]);

  const xHistogram = d3.scaleLinear()
    .domain([binsStart, binsStop])
    .range([barStep + nullGap, width]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xHistogram).tickSizeOuter(0).tickValues(
      bins.map(b => b.x0).concat([binsStop])
    ));

  const nullBarWidth = barStep;
  const xNull = d3.scaleBand()
    .domain(["null"])
    .range([0, nullBarWidth]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xNull).tickSizeOuter(0));

  g.append("g")
    .attr("transform", "translate(-5,0)")
    .call(d3.axisLeft(y).ticks(5));

  g.selectAll("rect.hist")
    .data(bins)
    .join("rect")
    .attr("class", "hist")
    .attr("x", d => xHistogram(d.x0) + 1)
    .attr("width", d => Math.max(0, xHistogram(d.x1) - xHistogram(d.x0) - 1))
    .attr("y", d => y(d.length))
    .attr("height", d => height - y(d.length))
    .attr("fill", "steelblue");

  g.append("rect")
    .attr("x", xNull("null") + 1)
    .attr("width", Math.max(0, xNull.bandwidth() - 1))
    .attr("y", y(nullCount))
    .attr("height", height - y(nullCount))
    .attr("fill", "#aaa");
})();
