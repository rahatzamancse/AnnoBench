library(ggplot2)
library(scales)

df <- data.frame(
  x = c(0.6, 0.7, 1.9, 2.8, 4.8, 1.7, 0.6, 3.3, 1.0, 2.1, 8.0, 15.0),
  y = c(60, 35, 50, 10, 30, 2.5, 0.1, 0.3, 0.02, 0.01, 0.01, 0.2)
)

ggplot(df, aes(x = x, y = y)) +
  geom_point(
    color = "#F1A92A",
    fill  = "#F1A92A",
    size  = 2.8,
    shape = 16
  ) +
  scale_x_continuous(
    limits = c(0, 16),
    breaks = c(0, 1, 2, 5, 10, 15),
    expand = c(0, 0)
  ) +
  scale_y_log10(
    limits = c(0.01, 100),
    breaks = c(0.1, 1, 2, 5, 10, 20, 50, 100),
    labels = function(x) ifelse(x == 100, "100%", x)
  ) +
  labs(
    title = "Here’s how the new coronavirus compares with other infectious\ndiseases:",
    x = "Average number of people infected by each sick person",
    y = "Fatality rate\n(log scale)"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    panel.grid.major = element_line(color = "#e6e6e6", linewidth = 0.4),
    panel.grid.minor = element_blank(),

    axis.text = element_text(size = 11, color = "#777"),
    axis.title = element_text(size = 11, color = "#777"),
    axis.title.x = element_text(margin = margin(t = 10)),
    axis.title.y = element_text(margin = margin(r = 10)),

    axis.line.x = element_line(color = "#666", linewidth = 0.4),
    axis.line.y = element_blank(),

    plot.title = element_text(
      size = 16,
      color = "#222",
      hjust = 0,
      margin = margin(b = 10)
    ),

    plot.margin = margin(t = 55, r = 20, b = 55, l = 70)
  )

