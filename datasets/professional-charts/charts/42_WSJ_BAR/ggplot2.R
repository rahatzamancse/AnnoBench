# R / ggplot2 code to replicate the chart (no weekend shading, no annotations)

library(ggplot2)

# Data
df <- data.frame(
  date = as.Date(c(
    "2020-05-26","2020-05-27","2020-05-28","2020-05-29",
    "2020-05-30","2020-05-31","2020-06-01","2020-06-02",
    "2020-06-03","2020-06-04","2020-06-05","2020-06-06",
    "2020-06-07"
  )),
  value = c(2, 5, 35, 92, 160, 182, 130, 156, 92, 36, 50, 95, 72)
)

# Custom x-axis labels: show month only on the 1st
df$label <- ifelse(
  format(df$date, "%d") == "01",
  paste0(as.integer(format(df$date, "%d")), "\n", format(df$date, "%B")),
  as.integer(format(df$date, "%d"))
)

# Plot
ggplot(df, aes(x = date, y = value)) +
  geom_col(fill = "#ffd21a", width = 0.75) +
  scale_y_continuous(
    limits = c(0, 210),
    breaks = c(0, 50, 100, 150, 200),
    expand = c(0, 0)
  ) +
  scale_x_date(
    breaks = df$date,
    labels = df$label,
    expand = c(0.1, 0.1)
  ) +
  labs(
    title = "Estimated number of places with protests",
    x = NULL,
    y = NULL
  ) +
  theme_minimal(base_size = 11) +
  theme(
    plot.title = element_text(
      hjust = 0,
      face = "bold",
      size = 14
    ),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#e6e6e6", linewidth = 0.4),
    axis.text = element_text(color = "#333"),
    axis.ticks = element_line(color = "#777"),
    axis.ticks.length = unit(3, "pt"),
    plot.margin = margin(t = 34, r = 10, b = 34, l = 44)
  )
