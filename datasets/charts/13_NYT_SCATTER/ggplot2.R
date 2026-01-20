# ggplot2 replication (no country text annotations)

library(ggplot2)

df <- data.frame(
  guns_m = c(
    280,
    3, 18, 46, 60,
    1.5, 2.2, 3.0, 4.2, 5.5, 6.5, 7.8, 9.0, 10.5, 12.0, 13.5, 14.8, 16.0, 17.2,
    19.0, 21.0, 23.0, 25.0, 28.0, 31.0, 35.0
  ),
  shooters = c(
    90,
    24, 18, 10, 5,
    3.0, 2.5, 4.0, 2.0, 6.0, 1.2, 3.8, 2.2, 7.0, 4.8, 2.8, 5.5, 1.8, 6.8,
    3.2, 2.0, 4.2, 1.0, 3.0, 2.2, 1.5
  )
)

# Layout params to mimic Vega padding and plot size
plot_w <- 560
plot_h <- 400

p <- ggplot(df, aes(x = guns_m, y = shooters)) +
  geom_point(color = "#c85a57", fill = "#c85a57", size = 3.6, stroke = 0) +
  scale_x_continuous(
    limits = c(0, 300),
    breaks = c(100, 200, 300),
    labels = c("100 million\nguns", "200 million\nguns", "300 million\nguns"),
    expand = expansion(mult = c(0, 0))
  ) +
  scale_y_continuous(
    limits = c(0, 100),
    breaks = c(40, 60, 80, 100),
    expand = expansion(mult = c(0, 0))
  ) +
  labs(
    title = "Graph A",
    x = NULL,
    y = NULL
  ) +
  theme_minimal(base_size = 11) +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    # Gridlines
    panel.grid.major = element_line(color = "#efefef", linewidth = 0.6),
    panel.grid.minor = element_blank(),

    # Axis styling
    axis.text = element_text(color = "#9a9a9a", size = 11),
    axis.ticks = element_line(color = "#dcdcdc", linewidth = 0.6),
    axis.ticks.length = unit(3, "pt"),
    axis.line = element_line(color = "#dcdcdc", linewidth = 0.6),

    # Titles
    plot.title = element_text(color = "#222222", size = 14, hjust = 0),
    plot.margin = margin(t = 28, r = 20, b = 44, l = 70, unit = "pt")
  ) +
  # Add the small grey "mass shooters" label at the top-left, like the original
  annotate(
    "text",
    x = -Inf, y = Inf,
    label = "mass\nshooters",
    hjust = -0.05, vjust = 1.1,
    color = "#9a9a9a",
    size = 3.3
  )

# Print plot
print(p)

# If you want the exported image to match the 560x400 inner plot area closely:
# ggsave("graphA.png", p, width = (plot_w + 70 + 20) / 96, height = (plot_h + 28 + 44) / 96, dpi = 96)

