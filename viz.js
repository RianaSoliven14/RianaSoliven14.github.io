let currentScene = 1;
let globalData, globalByYear, topCountries, countryTrends;
let viewMode = 'total';
let visibleCountries = []

const margin = {top: 40, right: 80, bottom: 60, left: 80};
const width = 800 - margin.left - margin.right;
const height = 400 - margin.bottom - margin.top;

function initializeVisualization() {
    Promise.all([
        d3.csv("annual-co2-emissions-per-country-cleaned.csv"),
        d3.csv("co-emissions-per-capita-cleaned.csv")
    ]).then(function([totalData, perCapData]) {
        
        globalData = totalData
            .filter(d => {
                const emissionValue = d["Annual CO2 emissions"];
                return emissionValue && emissionValue !== "" && !isNaN(+emissionValue) && +emissionValue > 0;
            })
            .map(d => ({
                country_code: d.Code,
                country_name: d.Entity,
                year: +d.Year,
                emissions: +d["Annual CO2 emissions"] / 1_000_000_000 // Convert tonnes to gigatons
            }))
            .filter(d => d.country_name && d.year && d.emissions);
        
        perCapitaData = perCapData
            .filter(d => {
                const emissionValue = d["Annual CO₂ emissions (per capita)"];
                return emissionValue && emissionValue !== "" && !isNaN(+emissionValue) && +emissionValue > 0;
            })
            .map(d => ({
                country_code: d.Code,
                country_name: d.Entity,
                year: +d.Year,
                emissions_per_capita: +d["Annual CO₂ emissions (per capita)"]
            }))
            .filter(d => d.country_name && d.year && d.emissions_per_capita);
        
        processDataForScenes();
        showScene(1);
        
    });
}

function processDataForScenes() {
    const yearGroups = d3.rollup(globalData, 
        v => d3.sum(v, d => d.emissions), 
        d => d.year
    );
    
    globalByYear = Array.from(yearGroups, ([year, totalEmissions]) => ({
        year: year,
        totalEmissions: totalEmissions
    })).sort((a, b) => a.year - b.year);

    const latestYear = d3.max(globalData, d => d.year);
    
    const totalEmissionsLatest = globalData
        .filter(d => d.year === latestYear && d.emissions > 0)
        .sort((a, b) => b.emissions - a.emissions)
        .slice(0, 15);

    const perCapitaLatest = perCapitaData
        .filter(d => d.year === latestYear && d.emissions_per_capita > 0);
    
    const perCapitaLookup = {};
    perCapitaLatest.forEach(d => {
        perCapitaLookup[d.country_name] = d.emissions_per_capita;
    });

    topCountries = totalEmissionsLatest
        .filter(d => perCapitaLookup[d.country_name] !== undefined)
        .map(d => ({
            ...d,
            emissions_per_capita: perCapitaLookup[d.country_name]
        }))
        .slice(0, 15);

    console.log("Countries with both total and per capita data:", topCountries.length);

    const top8Countries = topCountries.slice(0, 8).map(d => d.country_name);
    countryTrends = top8Countries.map(country => ({
        country: country,
        values: globalData
            .filter(d => d.country_name === country && d.emissions > 0)
            .sort((a, b) => a.year - b.year)
    }));
    
    visibleCountries = top8Countries.slice();
}

function showScene(sceneNum) {
    currentScene = sceneNum;
    
    d3.selectAll('.scene').classed('active', false);
    
    d3.select(`#scene${sceneNum}`).classed('active', true);
    
    d3.select('#scene-counter').text(`Scene ${sceneNum} of 3`);
    d3.select('#prev-btn').property('disabled', sceneNum === 1);
    d3.select('#next-btn').property('disabled', sceneNum === 3);
    
    const chartContainer = d3.select(`#chart${sceneNum}`);
    
    if (chartContainer.select("svg").empty()) {
        switch(sceneNum) {
            case 1: drawGlobalTrend(); break;
            case 2: drawTopCountries(); break;
            case 3: drawCountryComparison(); break;
        }
    }
}

function nextScene() {
    if (currentScene < 3) {
        showScene(currentScene + 1);
    }
}

function previousScene() {
    if (currentScene > 1) {
        showScene(currentScene - 1);
    }
}

function toggleView(mode) {
    viewMode = mode;
    d3.selectAll('.controls button').classed('active', false);
    d3.select(`#${mode}-btn`).classed('active', true);
    
    if (currentScene === 2) {
        // scales for views
        const totalMax = d3.max(topCountries, d => d.emissions);
        const perCapitaMax = d3.max(topCountries, d => d.emissions_per_capita);
        
        const xScaleTotal = d3.scaleLinear()
            .domain([0, totalMax])
            .range([0, width - 200]);
            
        const xScalePerCapita = d3.scaleLinear()
            .domain([0, perCapitaMax])
            .range([0, width - 200]);
        
        // transition
        d3.select("#chart2").selectAll(".bar")
            .transition()
            .duration(1000)
            .attr("width", d => {
                if (mode === 'total') {
                    return xScaleTotal(d.emissions);
                } else {
                    return xScalePerCapita(d.emissions_per_capita);
                }
            })
            .style("fill", mode === 'total' ? "#e67e22" : "#8e44ad");
        
        // Update value labels
        d3.select("#chart2").selectAll(".value-label")
            .transition()
            .duration(1000)
            .attr("x", d => {
                if (mode === 'total') {
                    return 185 + xScaleTotal(d.emissions);
                } else {
                    return 185 + xScalePerCapita(d.emissions_per_capita);
                }
            })
            .text(d => {
                if (mode === 'total') {
                    return d.emissions.toFixed(3) + " gt";
                } else {
                    return d.emissions_per_capita.toFixed(1) + " t";
                }
            });
        
        // Update axis
        const currentScale = mode === 'total' ? xScaleTotal : xScalePerCapita;
        const axisFormat = mode === 'total' 
            ? d => d.toFixed(3)
            : d => d.toFixed(1);
        
        d3.select("#chart2").select(".axis")
            .transition()
            .duration(1000)
            .call(d3.axisBottom(currentScale).tickFormat(axisFormat).ticks(5));
        
        // Update axis label
        d3.select("#chart2").select(".axis-label")
            .transition()
            .duration(1000)
            .text(mode === 'total' ? "CO2 Emissions (gigatons)" : "CO2 Emissions (tonnes per capita)");
    }
}

function drawGlobalTrend() {
    const svg = d3.select("#chart1")
        .append("svg")
        .attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom);

    const g = svg.append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    // scales
    const xScale = d3.scaleLinear()
        .domain(d3.extent(globalByYear, d => d.year))
        .range([0, width]);

    const yScale = d3.scaleLinear()
        .domain([0, d3.max(globalByYear, d => d.totalEmissions)])
        .range([height, 0]);

    // line generator
    const line = d3.line()
        .x(d => xScale(d.year))
        .y(d => yScale(d.totalEmissions));

    // draw line
    g.append("path")
        .datum(globalByYear)
        .attr("class", "line")
        .attr("d", line)
        .style("stroke", "#3498db")
        .style("stroke-width", "3px");

    g.selectAll(".hover-circle")
        .data(globalByYear)
        .enter().append("circle")
        .attr("class", "hover-circle")
        .attr("cx", d => xScale(d.year))
        .attr("cy", d => yScale(d.totalEmissions))
        .attr("r", 8)
        .style("fill", "transparent")
        .style("cursor", "pointer")
        .on("mouseover", function(event, d) {
            // add dot
            d3.select(this)
                .style("fill", "#3498db")
                .style("stroke", "white")
                .style("stroke-width", "2px");
            
            showTooltip(event, `Year: ${d.year}<br/>Global Emissions: ${Math.round(d.totalEmissions).toLocaleString()} gt`);
        })
        .on("mouseout", function(event, d) {
            // remove dot
            d3.select(this)
                .style("fill", "transparent")
                .style("stroke", "none");
            
            hideTooltip();
        });

    // add axes
    g.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(xScale).tickFormat(d3.format("d")));

    g.append("g")
        .attr("class", "axis")
        .call(d3.axisLeft(yScale));

    // axis labels
    g.append("text")
        .attr("transform", "rotate(-90)")
        .attr("y", 0 - margin.left)
        .attr("x", 0 - (height / 2))
        .attr("dy", "1em")
        .style("text-anchor", "middle")
        .text("Total CO2 Emissions (gigatons)");

    g.append("text")
        .attr("transform", `translate(${width / 2}, ${height + margin.bottom - 10})`)
        .style("text-anchor", "middle")
        .text("Year");
}

function drawTopCountries() {
    const svg = d3.select("#chart2")
        .append("svg")
        .attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom);

    const g = svg.append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    // scales (start with total emissions view)
    const yScale = d3.scaleBand()
        .domain(topCountries.map(d => d.country_name))
        .range([0, height])
        .padding(0.1);

    const xScale = d3.scaleLinear()
        .domain([0, d3.max(topCountries, d => d.emissions)])
        .range([0, width - 200]);

    // draw bars
    g.selectAll(".bar")
        .data(topCountries)
        .enter().append("rect")
        .attr("class", "bar")
        .attr("y", d => yScale(d.country_name))
        .attr("x", 180)
        .attr("height", yScale.bandwidth())
        .attr("width", d => xScale(d.emissions))
        .style("fill", "#e67e22")
        .on("mouseover", function(event, d) {
            const value = viewMode === 'total' ? d.emissions : d.emissions_per_capita;
            const unit = viewMode === 'total' ? 'gt' : 't per capita';
            const displayValue = viewMode === 'total' ? value.toFixed(3) : value.toFixed(1);
            showTooltip(event, `${d.country_name}<br/>Emissions: ${displayValue} ${unit}<br/>Year: ${d.year}`);
        })
        .on("mouseout", hideTooltip);

    // add country labels
    g.selectAll(".country-label")
        .data(topCountries)
        .enter().append("text")
        .attr("class", "country-label")
        .attr("x", 170)
        .attr("y", d => yScale(d.country_name) + yScale.bandwidth() / 2)
        .attr("dy", "0.35em")
        .style("text-anchor", "end")
        .style("font-size", "11px")
        .text(d => d.country_name.length > 15 ? d.country_name.substring(0, 15) + "..." : d.country_name);

    // add value labels on bars
    g.selectAll(".value-label")
        .data(topCountries)
        .enter().append("text")
        .attr("class", "value-label")
        .attr("x", d => 185 + xScale(d.emissions))
        .attr("y", d => yScale(d.country_name) + yScale.bandwidth() / 2)
        .attr("dy", "0.35em")
        .style("font-size", "9px")
        .style("fill", "#666")
        .text(d => d.emissions.toFixed(3) + " gt");

    // add axis
    g.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(180, ${height})`)
        .call(d3.axisBottom(xScale)
            .tickFormat(d => d.toFixed(3))
            .ticks(5));

    // axis label
    g.append("text")
        .attr("class", "axis-label")
        .attr("transform", `translate(${width / 2 + 90}, ${height + 40})`)
        .style("text-anchor", "middle")
        .style("font-size", "12px")
        .text("CO2 Emissions (gigatons)");
}

function drawCountryComparison() {
    const svg = d3.select("#chart3")
        .append("svg")
        .attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom);

    const g = svg.append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    // scales
    const xScale = d3.scaleLinear()
        .domain(d3.extent(globalData, d => d.year))
        .range([0, width]);

    const yScale = d3.scaleLinear()
        .domain([0, d3.max(globalData, d => d.emissions)])
        .range([height, 0]);

    const colorScale = d3.scaleOrdinal(d3.schemeCategory10);

    // line generator
    const line = d3.line()
        .x(d => xScale(d.year))
        .y(d => yScale(d.emissions));

    // draw lines for each country
    countryTrends.forEach((country, i) => {
        const isVisible = visibleCountries.includes(country.country);
        
        g.append("path")
            .datum(country.values)
            .attr("class", `line line-${country.country.replace(/\s+/g, '')}`)
            .attr("d", line)
            .style("stroke", colorScale(i))
            .style("stroke-width", "2px")
            .style("fill", "none")
            .style("opacity", isVisible ? 1 : 0);

        // add invisible circles for hover interaction on each line
        if (isVisible) {
            g.selectAll(`.hover-point-${country.country.replace(/\s+/g, '')}`)
                .data(country.values)
                .enter().append("circle")
                .attr("class", `hover-point hover-point-${country.country.replace(/\s+/g, '')}`)
                .attr("cx", d => xScale(d.year))
                .attr("cy", d => yScale(d.emissions))
                .attr("r", 6)
                .style("fill", "transparent")
                .style("cursor", "pointer")
                .on("mouseover", function(event, d) {
                    // highlight the point
                    d3.select(this)
                        .style("fill", colorScale(i))
                        .style("stroke", "white")
                        .style("stroke-width", "2px");
                    
                    // highlight the corresponding line
                    g.select(`.line-${country.country.replace(/\s+/g, '')}`)
                        .style("stroke-width", "4px");
                    
                    showTooltip(event, `${country.country}<br/>Year: ${d.year}<br/>Emissions: ${Math.round(d.emissions).toLocaleString()} gt`);
                })
                .on("mouseout", function(event, d) {
                    // remove point highlight
                    d3.select(this)
                        .style("fill", "transparent")
                        .style("stroke", "none");
                    
                    // remove line highlight
                    g.select(`.line-${country.country.replace(/\s+/g, '')}`)
                        .style("stroke-width", "2px");
                    
                    hideTooltip();
                });
        }
    });

    // add axes
    g.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(xScale).tickFormat(d3.format("d")));

    g.append("g")
        .attr("class", "axis")
        .call(d3.axisLeft(yScale));

    // axis labels
    g.append("text")
        .attr("transform", "rotate(-90)")
        .attr("y", 0 - margin.left)
        .attr("x", 0 - (height / 2))
        .attr("dy", "1em")
        .style("text-anchor", "middle")
        .text("CO2 Emissions (gigatons)");

    g.append("text")
        .attr("transform", `translate(${width / 2}, ${height + margin.bottom - 10})`)
        .style("text-anchor", "middle")
        .text("Year");

    // create/update legend
    updateLegend();
}

function updateLegend() {
    const legend = d3.select("#legend");
    legend.selectAll("*").remove();
    
    const colors = d3.scaleOrdinal(d3.schemeCategory10);
    
    countryTrends.forEach((country, i) => {
        const isVisible = visibleCountries.includes(country.country);
        
        const legendItem = legend.append("div")
            .attr("class", `legend-item ${isVisible ? '' : 'inactive'}`)
            .style("cursor", "pointer")
            .on("click", () => toggleCountryLine(country.country));
        
        legendItem.append("span")
            .attr("class", "legend-color")
            .style("background-color", colors(i));
        
        legendItem.append("span")
            .text(country.country);
    });
}

function toggleCountryLine(country) {
    const index = visibleCountries.indexOf(country);
    if (index > -1) {
        visibleCountries.splice(index, 1);
    } else {
        visibleCountries.push(country);
    }
    
    if (currentScene === 3) {
        const countryClass = country.replace(/\s+/g, '');
        const isVisible = visibleCountries.includes(country);
        
        d3.select("#chart3").select(`.line-${countryClass}`)
            .transition()
            .duration(300)
            .style("opacity", isVisible ? 1 : 0);
        
        d3.select("#chart3").selectAll(`.hover-point-${countryClass}`)
            .transition()
            .duration(300)
            .style("opacity", isVisible ? 1 : 0)
            .style("pointer-events", isVisible ? "all" : "none");
        
        updateLegend();
    }
}

function showTooltip(event, html) {
    const tooltip = d3.select("#tooltip");
    tooltip.transition()
        .duration(200)
        .style("opacity", 1);
    tooltip.html(html)
        .style("left", (event.pageX + 10) + "px")
        .style("top", (event.pageY - 28) + "px");
}

function hideTooltip() {
    d3.select("#tooltip").transition()
        .duration(500)
        .style("opacity", 0);
}

document.addEventListener('DOMContentLoaded', function() {
    initializeVisualization();
});