library(ggplot2)

df <- data.frame(
  price = c(
    3.2, 3.5, 3.5, 3.8, 4.0, 4.0, 4.2, 4.5, 4.5, 4.8,
    5.0, 5.2, 5.0, 5.5, 5.5, 5.5, 6.0, 6.5, 7.0, 7.0,
    7.2, 7.5, 7.5, 7.5, 8.0, 8.0, 8.2, 8.5, 8.5, 8.5,
    9.0, 9.0, 9.0, 9.5, 9.5, 10.0, 10.0, 10.5, 11.0, 11.5,
    12.0, 12.0
  ),
  damage = c(
    -3, -2, -4, -2.5, -3, -1.5, -3.5, 8, -3, 5,
    -2, 30, 20, 4, 3, -2, 2, -1, 16, -1,
    0, 1, -1, 0, -1, 5, 5, -8, 3, 5,
    -3, 3, -2, -3, -2, -3, 3, -3, -3, -3.5,
    -5, -6
  )
)

p <- ggplot(df, aes(x = price, y = damage)) +
  geom_hline(yintercept = 0, color = "#bbb", linewidth = 0.6) +
  geom_point(
    color = "#e3645a", fill = "#e3645a",
    size = 3, alpha = 0.55, stroke = 0, shape = 16
  ) +
  scale_x_continuous(
    limits = c(2, 13),
    breaks = c(4, 6, 8, 10, 12),
    expand = expansion(mult = 0)
  ) +
  scale_y_continuous(
    limits = c(-12, 32),
    breaks = c(-10, 0, 10, 20, 30),
    expand = expansion(mult = 0),
    position = "right"
  ) +
  labs(
    title = "Kahramanmaras, share of buildings probably damaged\ncompared with expected*, %",
    x = "Price per square metre, lira, \u2018000",
    y = NULL,
    caption = "*Based on average building footprint"
  ) +
  theme_minimal(base_size = 12) +
  theme(
    plot.background  = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor   = element_blank(),
    panel.grid.major.y = element_line(color = "#e8e8e8", linewidth = 0.5),
    axis.text   = element_text(color = "#888", size = 11),
    axis.ticks  = element_line(color = "#ddd", linewidth = 0.5),
    axis.ticks.length = unit(3, "pt"),
    axis.line.x = element_line(color = "#ddd", linewidth = 0.5),
    axis.title.x = element_text(
      color = "#333", size = 12, face = "bold", margin = margin(t = 8)
    ),
    plot.title = element_text(
      color = "#222", size = 14, face = "bold", hjust = 0,
      margin = margin(b = 12)
    ),
    plot.caption = element_text(
      color = "#999", size = 9, hjust = 0, margin = margin(t = 10)
    ),
    plot.margin = margin(t = 20, r = 60, b = 20, l = 20, unit = "pt")
  )

print(p)
