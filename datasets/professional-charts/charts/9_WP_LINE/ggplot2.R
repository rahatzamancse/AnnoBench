# ggplot2 recreation of the plain chart (lines + grid + 0-rule + end dots + end labels + title/subtitle)
# Packages
library(ggplot2)
library(dplyr)
library(lubridate)

df <- tibble::tribble(
  ~date,        ~series,               ~value,
  "2021-08-01",  "Used-vehicle prices",  0.0,
  "2021-09-01",  "Used-vehicle prices", -0.5,
  "2021-10-01",  "Used-vehicle prices",  2.5,
  "2021-11-01",  "Used-vehicle prices",  5.0,
  "2021-12-01",  "Used-vehicle prices",  8.6,
  "2022-01-01",  "Used-vehicle prices",  9.7,
  "2022-02-01",  "Used-vehicle prices",  9.5,
  "2022-03-01",  "Used-vehicle prices",  5.0,
  "2022-04-01",  "Used-vehicle prices",  4.6,
  "2022-05-01",  "Used-vehicle prices",  6.9,
  "2022-06-01",  "Used-vehicle prices",  8.7,
  "2022-07-01",  "Used-vehicle prices",  8.3,
  "2022-08-01",  "Used-vehicle prices",  8.1,

  "2021-08-01",  "New-vehicle prices",   0.0,
  "2021-09-01",  "New-vehicle prices",   1.0,
  "2021-10-01",  "New-vehicle prices",   2.2,
  "2021-11-01",  "New-vehicle prices",   3.6,
  "2021-12-01",  "New-vehicle prices",   4.8,
  "2022-01-01",  "New-vehicle prices",   4.8,
  "2022-02-01",  "New-vehicle prices",   5.0,
  "2022-03-01",  "New-vehicle prices",   5.2,
  "2022-04-01",  "New-vehicle prices",   6.2,
  "2022-05-01",  "New-vehicle prices",   7.5,
  "2022-06-01",  "New-vehicle prices",   8.3,
  "2022-07-01",  "New-vehicle prices",   9.0,
  "2022-08-01",  "New-vehicle prices",  10.0,

  "2021-08-01",  "Rental companies",     0.0,
  "2021-09-01",  "Rental companies",    -0.8,
  "2021-10-01",  "Rental companies",    -2.0,
  "2021-11-01",  "Rental companies",    -2.0,
  "2021-12-01",  "Rental companies",    -4.0,
  "2022-01-01",  "Rental companies",   -10.0,
  "2022-02-01",  "Rental companies",    -7.2,
  "2022-03-01",  "Rental companies",     4.0,
  "2022-04-01",  "Rental companies",     4.6,
  "2022-05-01",  "Rental companies",     6.9,
  "2022-06-01",  "Rental companies",     4.2,
  "2022-07-01",  "Rental companies",    -5.5,
  "2022-08-01",  "Rental companies",    -6.0
) %>%
  mutate(
    date = as.Date(date),
    series = factor(series, levels = c("New-vehicle prices", "Used-vehicle prices", "Rental companies"))
  )

cols <- c(
  "New-vehicle prices" = "#6B8F3F",
  "Used-vehicle prices" = "#2D4C93",
  "Rental companies" = "#9D56A5"
)

# End points for dots + labels
end_pts <- df %>%
  group_by(series) %>%
  slice_max(date, n = 1, with_ties = FALSE) %>%
  ungroup() %>%
  mutate(
    endLabel = case_when(
      series == "New-vehicle prices" ~ "10%",
      series == "Used-vehicle prices" ~ "8%",
      TRUE ~ "-6%"
    )
  )

# X-axis ticks (as in the Vega/Vega-Lite spec)
xticks <- as.Date(c("2021-08-01", "2021-11-01", "2022-02-01", "2022-05-01"))
xlabels <- c("Aug.\n2021", "Nov.", "Feb.\n2022", "May")

p <- ggplot(df, aes(x = date, y = value, color = series, group = series)) +
  # gridlines only on y major ticks
  geom_hline(yintercept = c(-10, 0, 10), color = "#E6E6E6", linewidth = 0.6) +
  # darker 0-rule on top
  geom_hline(yintercept = 0, color = "#8C8C8C", linewidth = 0.9) +
  # series lines
  geom_line(linewidth = 1.15, lineend = "round", linejoin = "round") +
  # end dots
  geom_point(
    data = end_pts,
    aes(x = date, y = value),
    inherit.aes = FALSE,
    size = 3.2,
    shape = 16
  ) +
  # end labels (nudged right)
  geom_text(
    data = end_pts,
    aes(x = date, y = value, label = endLabel, color = series),
    inherit.aes = FALSE,
    hjust = 0,
    nudge_x = 25, # ~18px-ish; tune if needed
    size = 4,
    fontface = "bold"
  ) +
  scale_color_manual(values = cols, guide = "none") +
  scale_y_continuous(
    limits = c(-10, 10),
    breaks = c(-10, 0, 10),
    labels = function(v) paste0(v, "%"),
    expand = expansion(mult = c(0, 0))
  ) +
  scale_x_date(
    breaks = xticks,
    labels = xlabels,
    expand = expansion(mult = c(0.02, 0.06))
  ) +
  labs(
    title = "Cars and trucks show different pressures on prices",
    subtitle = "Percent change in consumer price index since August 2021, seasonally adjusted",
    x = NULL,
    y = NULL
  ) +
  theme_minimal(base_family = "sans", base_size = 11) +
  theme(
    plot.title.position = "plot",
    plot.subtitle.position = "plot",
    plot.title = element_text(face = "bold", size = 18, hjust = 0),
    plot.subtitle = element_text(size = 12, hjust = 0, margin = margin(b = 10)),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_blank(), # we draw our own
    axis.text = element_text(color = "black", size = 11),
    axis.ticks = element_blank(),
    axis.line = element_blank(),
    plot.margin = margin(t = 10, r = 18, b = 10, l = 10)
  ) +
  coord_cartesian(clip = "off")

print(p)

