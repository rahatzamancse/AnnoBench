// Ridgeline Plot (static) — D3.js version of the Observable notebook
// Assumptions:
// - Your HTML imports D3 (v7+) and then this JS file.
// - "traffic.csv" is available relative to the HTML page (same folder unless you change TRAFFIC_CSV_URL).
//
// The CSV is expected to have columns at least: name, date, value
// where date is parseable by new Date(...), and value is numeric.

(() => {
  const TRAFFIC_CSV_URL = "traffic.csv";

  const overlap = 8;
  const width = 928;
  const marginTop = 40;
  const marginRight = 20;
  const marginBottom = 30;
  const marginLeft = 120;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("style", "max-width: 100%; height: auto; display: block;");

  function parseRow(d) {
    // Try to parse date robustly
    const dt = d.date instanceof Date ? d.date : new Date(d.date);
    return {
      name: d.name,
      date: dt,
      value: d.value == null || d.value === "" ? NaN : +d.value
    };
  }

  function prepareSeries(traffic) {
    // Prepare the series (same logic as Observable)
    const dates = Array.from(d3.group(traffic, (d) => +d.date).keys())
      .sort(d3.ascending)
      .map((t) => new Date(+t));

    const series = d3.groups(traffic, (d) => d.name).map(([name, values]) => {
      const valueByDate = new Map(values.map((d) => [+d.date, d.value]));
      return { name, values: dates.map((d) => valueByDate.get(+d)) };
    });

    return { dates, series };
  }

  function render(traffic) {
    const { dates, series } = prepareSeries(traffic);

    const height = series.length * 17;

    svg.attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);

    // Clear any previous render
    svg.selectAll("*").remove();

    // Scales
    const x = d3
      .scaleTime()
      .domain(d3.extent(dates))
      .range([marginLeft, width - marginRight]);

    const y = d3
      .scalePoint()
      .domain(series.map((d) => d.name))
      .range([marginTop, height - marginBottom]);

    const z = d3
      .scaleLinear()
      .domain([0, d3.max(series, (d) => d3.max(d.values))])
      .nice()
      .range([0, -overlap * y.step()]);

    // Area + top line (basis curve), with gaps for missing values
    const area = d3
      .area()
      .curve(d3.curveBasis)
      .defined((d) => !Number.isNaN(d))
      .x((d, i) => x(dates[i]))
      .y0(0)
      .y1((d) => z(d));

    const line = area.lineY1();

    // Axes
    svg
      .append("g")
      .attr("transform", `translate(0,${height - marginBottom})`)
      .call(d3.axisBottom(x).ticks(Math.max(2, Math.floor(width / 80))).tickSizeOuter(0));

    svg
      .append("g")
      .attr("transform", `translate(${marginLeft},0)`)
      .call(d3.axisLeft(y).tickSize(0).tickPadding(4))
      .call((g) => g.select(".domain").remove());

    // Series layers
    const g = svg.append("g");

    const group = g
      .selectAll("g")
      .data(series)
      .join("g")
      .attr("transform", (d) => `translate(0,${y(d.name) + 1})`);

    group
      .append("path")
      .attr("fill", "#ddd")
      .attr("d", (d) => area(d.values));

    group
      .append("path")
      .attr("fill", "none")
      .attr("stroke", "black")
      .attr("stroke-width", 1)
      .attr("d", (d) => line(d.values));
  }

  function showError(err) {
    svg.selectAll("*").remove();
    svg
      .append("text")
      .attr("x", 12)
      .attr("y", 24)
      .attr("font-family", "system-ui, -apple-system, Segoe UI, Roboto, sans-serif")
      .attr("font-size", 14)
      .text("Failed to load traffic.csv. Check the console and file path.");
    // eslint-disable-next-line no-console
    console.error(err);
  }

  // Load and render
  fetch(TRAFFIC_CSV_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} while fetching ${TRAFFIC_CSV_URL}`);
      return r.text();
    })
    .then((text) => {
      const rows = d3.csvParse(text, parseRow);

      // Filter out rows missing required fields (keep NaN values for gaps)
      const traffic = rows.filter((d) => d.name && d.date instanceof Date && !Number.isNaN(+d.date));

      render(traffic);
    })
    .catch(showError);
})();
