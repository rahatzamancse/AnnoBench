# Replicate the chart with ggplot2 (line only, no shaded region)
# Requirements:
# install.packages(c("ggplot2", "scales"))

library(ggplot2)
library(scales)

df <- data.frame(
  date = as.Date(c(
    "2020-03-01","2020-03-15","2020-03-29","2020-04-05","2020-04-12",
    "2020-04-19","2020-04-26","2020-05-03","2020-05-10","2020-05-17",
    "2020-05-24","2020-05-31"
  )),
  value = c(0, 1, 6, 16, 32, 48, 60, 70, 77, 82, 86, 90)
)

# Exact month tick positions (March, April, May)
month_ticks <- as.Date(c("2020-03-01", "2020-04-01", "2020-05-01"))

p <- ggplot(df, aes(x = date, y = value)) +
  geom_hline(yintercept = c(0, 50, 100, 150, 200), color = "#d9d9d9", linewidth = 0.6) +
  geom_line(color = "#111111", linewidth = 1.1, lineend = "round", linejoin = "round") +
  scale_x_date(
    breaks = month_ticks,
    labels = c("March", "April", "May"),
    expand = expansion(mult = c(0, 0))
  ) +
  scale_y_continuous(
    limits = c(0, 200),
    breaks = c(0, 50, 100, 150, 200),
    expand = expansion(mult = c(0, 0))
  ) +
  labs(
    title = "Projected cumulative deaths from coronavirus"
  ) +
  annotate(
    "text",
    x = min(df$date),
    y = 200,
    label = "THOUSANDS",
    hjust = 0, vjust = -0.4,
    size = 3.1,
    family = "sans",
    color = "#777777"
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major = element_blank(),
    panel.grid.minor = element_blank(),

    axis.title = element_blank(),
    axis.text.x = element_text(size = 14, color = "#111111", margin = margin(t = 10)),
    axis.text.y = element_text(size = 12, color = "#111111"),
    axis.ticks = element_blank(),

    plot.title = element_text(
      hjust = 0, size = 18, face = "bold",
      margin = margin(b = 12)
    ),

    plot.margin = margin(t = 44, r = 18, b = 52, l = 56)
  )

print(p)

