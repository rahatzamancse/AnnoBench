#!/usr/bin/env Rscript

# Load required libraries
library(ggplot2)
library(jsonlite)
library(dplyr)
library(lubridate)

# Read the data
data <- fromJSON("unemployment-across-industries.json")

# Convert date strings to Date objects
data$date <- as.POSIXct(data$date, format = "%Y-%m-%dT%H:%M:%S", tz = "UTC")

# Create the stacked area chart
p <- ggplot(data, aes(x = date, y = count, fill = series)) +
  geom_area(position = "stack", alpha = 0.8) +
  scale_x_datetime(date_labels = "%Y", date_breaks = "2 years") +
  scale_fill_manual(values = c(
    "Mining and Extraction" = "#393b79",
    "Construction" = "#5254a3",
    "Manufacturing" = "#6b6ecf",
    "Wholesale and Retail Trade" = "#9c9ede",
    "Transportation and Utilities" = "#637939",
    "Information" = "#8ca252",
    "Finance" = "#b5cf6b",
    "Business services" = "#cedb9c",
    "Education and Health" = "#8c6d31",
    "Leisure and hospitality" = "#bd9e39",
    "Other" = "#e7ba52",
    "Agriculture" = "#e7cb94",
    "Self-employed" = "#843c39"
  )) +
  theme_minimal() +
  theme(
    panel.grid.minor = element_blank(),
    legend.position = "right",
    plot.margin = margin(5, 5, 5, 5)
  ) +
  labs(
    x = NULL,
    y = NULL,
    fill = "Series"
  )

# Set the figure size to match the Vega-Lite spec (300x200 pixels)
# In R, we typically use inches, so convert pixels to inches (assuming 96 dpi)
width_inches <- 300 / 96
height_inches <- 200 / 96

# Save the plot
ggsave("render.png", plot = p, width = width_inches, height = height_inches, dpi = 96)

# Display the plot (if running interactively)
print(p)

