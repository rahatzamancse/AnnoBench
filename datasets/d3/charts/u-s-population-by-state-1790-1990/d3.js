// U.S. population by State, 1790–1990 (stacked normalized area chart)
// Assumes D3 (v7+) is loaded globally as `d3`.
// Expects a local file named `population.tsv` in the same directory as the HTML page (or adjust POP_TSV_URL).
// Fetches census divisions from GitHub (adjust if you need offline use).

(async function main() {
  const POP_TSV_URL = "population.tsv";
  const REGIONS_URL =
    "https://raw.githubusercontent.com/cphalpert/census-regions/7bdc6aa1cb0892361e90ce9ad54983041c2ad015/us%20census%20bureau%20regions%20and%20divisions.csv";

  const regionRank = [
    "New England",
    "Middle Atlantic",
    "South Atlantic",
    "East South Central",
    "West South Central",
    "East North Central",
    "West North Central",
    "Mountain",
    "Pacific"
  ];

  // ---------- Load region mapping ----------
  const regions = await d3.csv(REGIONS_URL);
  const regionByState = new Map(regions.map((d) => [d.State, d.Division]));

  // ---------- Load population data ----------
  const years = d3.range(1790, 2000, 10);

  // population.tsv has a blank header for the state name column (Observable used d[""]).
  // We parse each row into { name, values: [..] }.
  const tsvText = await (await fetch(POP_TSV_URL)).text();
  const states = d3.tsvParse(tsvText, (d, i) => {
    if (i === 0) return null; // skip header row (Observable did this)
    const name = d[""] ?? d["State"] ?? d["state"] ?? d["NAME"] ?? d3.keys(d)[0];
    const values = years.map((y) => {
      const v = d[String(y)];
      return v ? +String(v).replace(/,/g, "") || 0 : 0;
    });
    return { name, values };
  }).filter(Boolean);

  // Sort by region rank, then total population descending.
  states.sort((a, b) => {
    const ra = regionRank.indexOf(regionByState.get(a.name));
    const rb = regionRank.indexOf(regionByState.get(b.name));
    return d3.ascending(ra, rb) || d3.descending(d3.sum(a.values), d3.sum(b.values));
  });

  // Build the wide table: [{date, Alabama:..., Alaska:...}, ...] with .columns like Observable.
  const wide = years.map((y, i) => {
    const row = { date: new Date(Date.UTC(y, 0, 1)) };
    for (const s of states) row[s.name] = s.values[i];
    return row;
  });
  wide.columns = ["date", ...states.map((s) => s.name)];

  // Stack to normalized (expand)
  const series = d3
    .stack()
    .keys(wide.columns.slice(1))
    .offset(d3.stackOffsetExpand)(wide);

  // ---------- Chart ----------
  const width = 928;
  const height = 720;
  const marginTop = 10;
  const marginRight = 10;
  const marginBottom = 30;
  const marginLeft = 40;

  const x = d3
    .scaleUtc()
    .domain(d3.extent(wide, (d) => d.date))
    .range([marginLeft, width - marginRight]);

  const y = d3.scaleLinear().range([height - marginBottom, marginTop]);

  const color = d3
    .scaleOrdinal()
    .domain(regionRank)
    .range(d3.schemeCategory10)
    .unknown("gray");

  // Create the SVG in the body (as requested).
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto");

  // Area generator
  const area = d3
    .area()
    .x((d) => x(d.data.date))
    .y0((d) => y(d[0]))
    .y1((d) => y(d[1]));

  // Filled areas
  svg
    .append("g")
    .attr("fill-opacity", 0.8)
    .selectAll("path")
    .data(series)
    .join("path")
    .attr("fill", (d) => color(regionByState.get(d.key)))
    .attr("d", area)
    .append("title")
    .text((d) => d.key);

  // Boundary (top edge) lines
  svg
    .append("g")
    .attr("fill", "none")
    .attr("stroke-width", 0.75)
    .selectAll("path")
    .data(series)
    .join("path")
    .attr("stroke", (d) => d3.lab(color(regionByState.get(d.key))).darker())
    .attr("d", area.lineY1());

  // Midline for textPath labels
  const midline = d3
    .line()
    .curve(d3.curveBasis)
    .x((d) => x(d.data.date))
    .y((d) => y((d[0] + d[1]) / 2));

  // Unique IDs for text paths
  const idBase = `state-${Math.random().toString(16).slice(2)}`;

  const defs = svg.append("defs");
  defs
    .selectAll("path")
    .data(series)
    .join("path")
    .attr("id", (d, i) => `${idBase}-${i}`)
    .attr("d", (d) => midline(d));

  // Labels along midlines
  svg
    .append("g")
    .style("font", "10px sans-serif")
    .attr("text-anchor", "middle")
    .selectAll("text")
    .data(series)
    .join("text")
    .attr("dy", "0.35em")
    .append("textPath")
    .attr("href", (d, i) => `#${idBase}-${i}`)
    .attr("startOffset", (d) => {
      // Place label near thickest point of band, clamped to [5%, 95%]
      const idx = d3.maxIndex(d, (p) => p[1] - p[0]);
      const t = idx / Math.max(1, d.length - 1);
      const clamped = Math.max(0.05, Math.min(0.95, t));
      return `${clamped * 100}%`;
    })
    .text((d) => d.key);

  // Axes
  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0));

  svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).ticks(10, "%"))
    .call((g) => g.select(".domain").remove());

  // ---------- Legend (static HTML, no interactivity) ----------
  const legend = d3
    .select("body")
    .append("div")
    .style("columns", "140px")
    .style("font", "10px sans-serif")
    .style("padding", "6px 0")
    .style("margin-left", `${marginLeft}px`);

  const items = legend
    .selectAll("div.legend-item")
    .data(color.domain())
    .join("div")
    .attr("class", "legend-item")
    .style("break-inside", "avoid")
    .style("display", "flex")
    .style("align-items", "center")
    .style("padding-bottom", "1px");

  items
    .append("div")
    .style("width", "20px")
    .style("height", "20px")
    .style("margin", "0 5px 0 0")
    .style("background", (d) => color(d));

  items.append("div").text((d) => d);
})().catch((err) => {
  console.error(err);
  d3.select("body").append("pre").text(String(err));
});
