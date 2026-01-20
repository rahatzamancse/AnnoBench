# R (ggplot2) replication
# install.packages(c("ggplot2","dplyr","tidyr"))
library(ggplot2)
library(dplyr)
library(tidyr)

df <- tibble::tribble(
  ~year, ~base, ~cut,
  2015, 1.08, 0.00,
  2016, 1.12, 0.00,
  2017, 1.16, 0.00,
  2018, 1.20, 0.00,
  2019, 1.30, 0.00,
  2020, 1.32, 0.00,
  2021, 1.36, 0.00,
  2022, 1.46, 0.00,
  2023, 1.58, 0.00,
  2024, 1.50, 0.18,
  2025, 1.52, 0.22,
  2026, 1.54, 0.26,
  2027, 1.56, 0.30,
  2028, 1.58, 0.34,
  2029, 1.60, 0.38,
  2030, 1.61, 0.44,
  2031, 1.62, 0.50,
  2032, 1.63, 0.54,
  2033, 1.64, 0.58
) %>%
  mutate(top = base + cut)

# Long data for stacked bars (base + cut)
bars <- df %>%
  mutate(
    base_part = base,
    cut_part = cut
  ) %>%
  select(year, base_part, cut_part) %>%
  pivot_longer(cols = c(base_part, cut_part), names_to = "part", values_to = "value") %>%
  mutate(
    part = factor(part, levels = c("base_part", "cut_part")),
    year_f = factor(year, levels = df$year)
  )

# Reference for segment stacking (so cut sits on top of base)
bars <- bars %>%
  group_by(year_f) %>%
  mutate(ymin = c(0, first(value)),
         ymax = c(first(value), sum(value))) %>%
  ungroup()

# Styling constants
col_gray <- "#d9d9d9"
col_purp <- "#8c1a86"
grid_col <- "#e6e6e6"
txt_dark <- "#111111"
txt_grey <- "#777777"

p <- ggplot() +
  # horizontal gridlines at specific values
  geom_hline(yintercept = c(0.5, 1.0, 1.5, 2.0), color = grid_col, linewidth = 0.5) +

  # stacked rectangles (use geom_rect for precise band width/padding)
  geom_rect(
    data = bars,
    aes(
      xmin = as.numeric(year_f) - 0.5 + 0.02,  # small outer padding
      xmax = as.numeric(year_f) + 0.5 - 0.02,
      ymin = ymin,
      ymax = ymax,
      fill = part
    ),
    color = NA
  ) +
  scale_fill_manual(values = c("base_part" = col_gray, "cut_part" = col_purp), guide = "none") +

  # axes scales
  scale_y_continuous(
    limits = c(0, 2.2),
    breaks = c(0.5, 1.0, 1.5, 2.0),
    labels = function(x) paste0("$", sprintf("%.1f", x)),
    expand = c(0, 0)
  ) +
  scale_x_continuous(
    breaks = c(which(df$year == 2015), which(df$year == 2023), which(df$year == 2033)),
    labels = c("2015", "2023", "2033"),
    expand = c(0, 0)
  ) +

  # titles
  labs(
    title = "Budget Cuts in the G.O.P. Plan",
    subtitle = "The bill’s caps on discretionary spending would result in larger and larger cuts each year,\nbeginning with a 13 percent reduction in 2024."
  ) +

  # small labels top-left inside the plot area
  annotate("text", x = 0.6, y = 2.24, label = "Discretionary spending",
           hjust = 0, vjust = 1, family = "sans", size = 3.6, color = txt_dark) +
  annotate("text", x = 0.6, y = 2.14, label = "$2.0 trillion",
           hjust = 0, vjust = 1, family = "sans", size = 3.3, color = txt_grey) +

  # theme to match look
  theme_minimal(base_family = "sans") +
  theme(
    panel.grid = element_blank(),
    axis.title = element_blank(),
    axis.text.x = element_text(color = txt_dark, size = 11, margin = margin(t = 8)),
    axis.text.y = element_text(color = txt_grey, size = 11),
    axis.ticks.x = element_blank(),
    axis.ticks.y = element_blank(),
    axis.line.x = element_line(color = txt_dark, linewidth = 0.8),
    plot.title = element_text(color = txt_dark, size = 18, face = "bold", hjust = 0),
    plot.subtitle = element_text(color = txt_grey, size = 10.5, hjust = 0, margin = margin(b = 10)),
    plot.margin = margin(t = 10, r = 20, b = 10, l = 20)
  ) +
  coord_cartesian(clip = "off")

print(p)

