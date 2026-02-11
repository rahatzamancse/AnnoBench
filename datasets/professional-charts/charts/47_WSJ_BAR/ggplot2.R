library(ggplot2)

df <- data.frame(
  year = 2000:2022,
  gdp = c(
    8.5, 8.3, 9.1, 10.0, 10.1, 11.4, 12.7, 14.2,
    9.7, 9.4, 10.6, 9.5, 7.9, 7.8, 7.3, 6.9,
    6.7, 6.9, 6.7, 6.0, 2.2, 8.1, 3.0
  )
)

# X-axis ticks shown in the figure
tick_years <- c(2000, 2010, 2020, 2022)

p <- ggplot(df, aes(x = factor(year), y = gdp)) +
  geom_col(fill = "#ef3b3f", width = 0.88) +
  scale_y_continuous(
    limits = c(0, 15),
    breaks = c(0, 5, 10, 15),
    expand = c(0, 0)
  ) +
  scale_x_discrete(
    breaks = as.character(tick_years),
    labels = as.character(tick_years),
    expand = c(0.02, 0.02)
  ) +
  labs(
    title = "Annual change in GDP",
    x = NULL,
    y = NULL
  ) +
  annotate(
    "text",
    x = -Inf, y = -Inf,
    label = "Notes: In constant prices; projections after 2021   Source: IMF",
    hjust = -0.02, vjust = -1.2,
    size = 3.2, colour = "#9a9a9a", family = "sans"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    # Title (left aligned)
    plot.title = element_text(
      hjust = 0, size = 20, face = "bold", colour = "#333333",
      margin = margin(b = 10)
    ),

    # Gridlines: only horizontal major gridlines
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(colour = "#e6e6e6", linewidth = 0.6),

    # Axes styling
    axis.text = element_text(colour = "#8c8c8c", size = 10),
    axis.ticks = element_blank(),
    axis.line.x = element_line(colour = "#6f6f6f", linewidth = 0.9),

    # Remove y-axis line
    axis.line.y = element_blank(),

    # Layout / margins to match the figure spacing
    plot.margin = margin(t = 18, r = 20, b = 22, l = 25),

    # Make room for footnote
    plot.caption = element_blank()
  ) +
  coord_cartesian(clip = "off")

print(p)

