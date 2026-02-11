// Data
const data = [
    { category: "Product A", value: 45 },
    { category: "Product B", value: 78 },
    { category: "Product C", value: 32 },
    { category: "Product D", value: 91 },
    { category: "Product E", value: 56 }
];

// Set dimensions and margins
const margin = { top: 40, right: 20, bottom: 60, left: 60 };
const width = 400;
const height = 300;
const innerWidth = width - margin.left - margin.right;
const innerHeight = height - margin.top - margin.bottom;

// Create SVG container
const svg = d3.select("body")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

// Add title
svg.append("text")
    .attr("x", 0)
    .attr("y", -20)
    .attr("text-anchor", "start")
    .style("font-size", "16px")
    .style("font-weight", "bold")
    .text("Product Sales Comparison");

// Create scales
const xScale = d3.scaleBand()
    .domain(data.map(d => d.category))
    .range([0, innerWidth])
    .padding(0.05);

const yScale = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.value)])
    .nice()
    .range([innerHeight, 0]);

// Add X axis
svg.append("g")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(xScale))
    .append("text")
    .attr("x", innerWidth / 2)
    .attr("y", 40)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Product");

// Add Y axis with grid lines
const yAxis = d3.axisLeft(yScale);
svg.append("g")
    .call(yAxis)
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -innerHeight / 2)
    .attr("y", -45)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "12px")
    .text("Sales Value");

// Add grid lines
svg.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(yScale)
        .tickSize(-innerWidth)
        .tickFormat("")
    )
    .style("stroke-dasharray", "3,3")
    .style("opacity", 0.3);

// Add bars
svg.selectAll(".bar")
    .data(data)
    .enter()
    .append("rect")
    .attr("class", "bar")
    .attr("x", d => xScale(d.category))
    .attr("y", d => yScale(d.value))
    .attr("width", xScale.bandwidth())
    .attr("height", d => innerHeight - yScale(d.value))
    .attr("fill", "steelblue")
    .on("mouseover", function () {
        d3.select(this).attr("fill", "darkblue");
    })
    .on("mouseout", function () {
        d3.select(this).attr("fill", "steelblue");
    });

