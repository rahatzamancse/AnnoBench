// Set dimensions and margins
const margin = { top: 10, right: 10, bottom: 30, left: 40 };
const width = 300;
const height = 200;
const innerWidth = width - margin.left - margin.right;
const innerHeight = height - margin.top - margin.bottom;

// Create SVG
const svg = d3.select("#chart")
    .append("svg")
    .attr("width", width)
    .attr("height", height);

const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

// Load and process data
d3.json("unemployment-across-industries.json").then(data => {
    // Parse dates
    data.forEach(d => {
        d.date = new Date(d.date);
    });

    // Get unique series (industries)
    const series = Array.from(new Set(data.map(d => d.series)));

    // Create stack data structure
    // Group by date and aggregate by series
    const dateMap = d3.rollup(
        data,
        v => {
            const obj = { date: v[0].date };
            v.forEach(d => {
                obj[d.series] = d.count;
            });
            return obj;
        },
        d => d.date.getTime()
    );

    const stackData = Array.from(dateMap.values()).sort((a, b) => a.date - b.date);

    // Create stack
    const stack = d3.stack()
        .keys(series)
        .order(d3.stackOrderNone)
        .offset(d3.stackOffsetNone);

    const stackedData = stack(stackData);

    // Create scales
    const xScale = d3.scaleTime()
        .domain(d3.extent(stackData, d => d.date))
        .range([0, innerWidth]);

    const yScale = d3.scaleLinear()
        .domain([0, d3.max(stackedData, layer => d3.max(layer, d => d[1]))])
        .range([innerHeight, 0]);

    // Color scale - using category20b to match Vega-Lite
    const colorScale = d3.scaleOrdinal()
        .domain(series)
        .range([
            "#393b79", "#5254a3", "#6b6ecf", "#9c9ede",
            "#637939", "#8ca252", "#b5cf6b", "#cedb9c",
            "#8c6d31", "#bd9e39", "#e7ba52", "#e7cb94",
            "#843c39", "#ad494a", "#d6616b", "#e7969c",
            "#7b4173", "#a55194", "#ce6dbd", "#de9ed6"
        ]);

    // Create area generator
    const area = d3.area()
        .x(d => xScale(d.data.date))
        .y0(d => yScale(d[0]))
        .y1(d => yScale(d[1]));

    // Draw areas
    g.selectAll(".area")
        .data(stackedData)
        .enter()
        .append("path")
        .attr("class", "area")
        .attr("d", area)
        .attr("fill", d => colorScale(d.key))
        .attr("opacity", 0.8);

    // Create axes
    const xAxis = d3.axisBottom(xScale)
        .tickFormat(d3.timeFormat("%Y"));

    const yAxis = d3.axisLeft(yScale);

    // Add X axis
    g.append("g")
        .attr("class", "x-axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(xAxis);

    // Add Y axis
    g.append("g")
        .attr("class", "y-axis")
        .call(yAxis);
}).catch(error => {
    console.error("Error loading data:", error);
    d3.select("#chart").append("p").text("Error loading data: " + error.message);
});
