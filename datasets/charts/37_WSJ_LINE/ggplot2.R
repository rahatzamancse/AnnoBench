# ggplot2 recreation (no text annotations) — font-safe version

library(ggplot2)
library(dplyr)
library(tibble)

df <- tribble(
  ~series, ~day, ~value,
  "Kennedy", 0, 66,
  "Kennedy", 20, 63,
  "Kennedy", 40, 72,
  "Kennedy", 60, 74,
  "Kennedy", 80, 77,
  "Kennedy", 100, 77,

  "Other presidents", 10, 50,
  "Other presidents", 30, 55,
  "Other presidents", 50, 58,
  "Other presidents", 60, 62,
  "Other presidents", 75, 66,
  "Other presidents", 100, 66,

  "Obama", 0, 57,
  "Obama", 10, 53,
  "Obama", 25, 50,
  "Obama", 40, 58,
  "Obama", 50, 52,
  "Obama", 70, 51,
  "Obama", 90, 54,
  "Obama", 100, 64,

  "Bush", 0, 56,
  "Bush", 20, 56,
  "Bush", 30, 61,
  "Bush", 45, 62,
  "Bush", 50, 57,
  "Bush", 65, 53,
  "Bush", 80, 58,
  "Bush", 90, 60,
  "Bush", 100, 61,

  "Biden", 0, 56.5,
  "Biden", 20, 55.5,
  "Biden", 35, 54.5,
  "Biden", 50, 53.8,
  "Biden", 60, 55.0,
  "Biden", 75, 56.5,
  "Biden", 100, 56.5,

  "Clinton", 0, 56,
  "Clinton", 10, 54,
  "Clinton", 25, 61,
  "Clinton", 40, 63,
  "Clinton", 50, 61,
  "Clinton", 70, 60,
  "Clinton", 90, 61,
  "Clinton", 100, 54,

  "Trump", 0, 44,
  "Trump", 20, 40,
  "Trump", 30, 39,
  "Trump", 45, 42,
  "Trump", 60, 39,
  "Trump", 70, 37,
  "Trump", 80, 39,
  "Trump", 90, 39,
  "Trump", 100, 40
)

series_order <- c("Kennedy","Other presidents","Obama","Bush","Biden","Clinton","Trump")
df <- df %>% mutate(series = factor(series, levels = series_order))
endpoints <- df %>% filter(day == 100)

color_map <- c(
  "Kennedy" = "#8CC6EE",
  "Other presidents" = "#CFCFCF",
  "Obama" = "#66B5E8",
  "Bush" = "#F3A39A",
  "Biden" = "#007BC3",
  "Clinton" = "#8CC6EE",
  "Trump" = "#F3A39A"
)

p <- ggplot(df, aes(day, value, group = series, color = series)) +
  # horizontal gridlines
  geom_hline(yintercept = c(30,40,50,60,70,80), color = "#E6E6E6", linewidth = 0.6) +
  # lines (Biden thicker)
  geom_line(data = df %>% filter(series != "Biden"),
            linewidth = 0.7, lineend = "round", linejoin = "round") +
  geom_line(data = df %>% filter(series == "Biden"),
            linewidth = 1.2, lineend = "round", linejoin = "round") +
  # endpoints at day 100
  geom_point(data = endpoints, size = 4.2, stroke = 0) +
  scale_color_manual(values = color_map, guide = "none") +
  scale_x_continuous(
    limits = c(0, 100),
    breaks = seq(0, 100, 10),
    labels = function(x) ifelse(x == 0, "0 days", as.character(x)),
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(30, 80),
    breaks = c(30, 40, 50, 60, 70, 80),
    labels = function(y) ifelse(y == 80, "80%", as.character(y)),
    expand = c(0, 0)
  ) +
  labs(title = "Approval ratings in the first 100 days of each presidency") +
  theme_minimal() +
  theme(
    panel.grid = element_blank(),
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    axis.line.x = element_line(color = "#333333", linewidth = 0.6),
    axis.ticks.x = element_line(color = "#333333", linewidth = 0.6),
    axis.ticks.length.x = unit(6, "pt"),

    axis.line.y = element_blank(),
    axis.ticks.y = element_blank(),

    axis.text = element_text(color = "#333333", size = 12),
    axis.title = element_blank(),

    plot.title = element_text(size = 18, face = "bold", hjust = 0, color = "#333333"),
    plot.margin = margin(t = 40, r = 140, b = 50, l = 70, unit = "pt")
  )

print(p)

