# Replicate: "The stock market-job market link" (plain chart, no annotations)
library(ggplot2)
library(scales)

df <- data.frame(
  sp = c(
    1031,1060,1085,1100,1120,1145,1160,1180,1200,1225,1250,1275,1300,1325,1350,
    1375,1400,1425,1450,1475,1500,1525,1550,1575,1600,1625,1650,1675,1700,1725,
    1750,1775,1800,1825,1850,1875,1900,1925,1950,1975,2000,2025,2050,2075,2100,
    2125,2150,2175,2200,2225,2250,2275,2300,2325,2350,2375,2400,2425,2450,2475,
    2500,2525,2550,2575,2585,2625,2650,2675,2700,2725,2750,2775,2800,2825,2850,
    2875,2900,2925,2950,2975,3000,3025,3050,3075,3100,3125,3150,3180,3200
  ),
  ur = c(
    9.4,9.6,9.7,9.8,9.6,9.4,9.2,9.1,9.0,9.0,9.1,9.0,8.9,8.8,8.7,
    8.6,8.5,8.4,8.2,8.1,8.0,7.9,7.8,7.7,7.6,7.5,7.4,7.3,7.2,7.1,
    7.0,6.9,6.8,6.6,6.5,6.4,6.2,6.1,5.9,5.8,5.6,5.5,5.4,5.3,5.2,
    5.1,5.0,4.9,4.9,4.8,4.7,4.7,4.6,4.6,4.5,4.4,4.4,4.3,4.2,4.1,
    4.1,4.0,3.9,3.9,4.4,3.9,3.8,3.8,3.7,3.7,3.6,3.6,3.6,3.6,3.6,
    3.6,3.6,3.5,3.5,3.5,3.5,3.5,3.5,3.5,3.5,3.5,3.5,3.5,3.5
  )
)

orange <- "#d38b2a"
grid_col <- "#d9d9d9"

ggplot(df, aes(x = sp, y = ur)) +
  geom_line(color = orange, linewidth = 0.9, lineend = "round", linejoin = "round") +
  geom_point(shape = 21, size = 2.0, stroke = 0.7, color = orange, fill = "white") +
  scale_x_continuous(
    limits = c(1000, 3500),
    breaks = c(1000, 1500, 2000, 2500, 3000, 3500),
    labels = label_comma(accuracy = 1)
  ) +
  scale_y_continuous(
    limits = c(3, 15),
    breaks = c(3, 6, 9, 12, 15)
  ) +
  labs(
    title = "The stock market-job market link",
    subtitle = "S&P 500 vs. monthly unemployment rate since June 2010",
    x = "S&P 500",
    y = "UNEMPLOYMENT RATE",
    caption = "Source: St. Louis Federal Reserve"
  ) +
  theme_minimal(base_family = "sans", base_size = 11) +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    panel.grid.major = element_line(color = grid_col, linewidth = 0.6),
    panel.grid.minor = element_blank(),

    axis.line = element_blank(),
    axis.ticks = element_blank(),

    plot.title.position = "plot",
    plot.title = element_text(size = 18, face = "bold", hjust = 0),
    plot.subtitle = element_text(size = 12, color = "#666", hjust = 0),

    axis.title.x = element_text(face = "bold", color = "#111", margin = margin(t = 10)),
    axis.title.y = element_text(face = "bold", color = "#111", margin = margin(r = 10)),

    axis.text = element_text(color = "#444"),

    plot.caption.position = "plot",
    plot.caption = element_text(hjust = 0, color = "#444", size = 9),
    plot.margin = margin(t = 12, r = 12, b = 28, l = 12)
  )

