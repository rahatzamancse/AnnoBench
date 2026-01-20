# ggplot2 recreation (no annotations). Produces a very close match in layout/colors/typography.
# If you see font warnings on some systems, just remove the "family" arguments.

library(ggplot2)
library(dplyr)
library(tidyr)

df <- tibble::tribble(
  ~outlet, ~`Strong Democrat`, ~`Weak Democrat`, ~`Lean Democrat`, ~Independent, ~`Lean Republican`, ~`Weak Republican`, ~`Strong Republican`,
  "Fox News", 9, 7, 9, 11, 20, 12, 32,
  "All television", 18, 12, 14, 11, 13, 13, 19,
  "All national\nbroadcast news", 22, 11, 15, 11, 11, 13, 17,
  "CNN", 33, 14, 20, 9, 9, 7, 8,
  "MSNBC", 41, 11, 20, 8, 9, 5, 6
)

cats <- c(
  "Strong Democrat",
  "Weak Democrat",
  "Lean Democrat",
  "Independent",
  "Lean Republican",
  "Weak Republican",
  "Strong Republican"
)

palette <- c(
  "Strong Democrat"   = "#1E5D99",
  "Weak Democrat"     = "#6B8FB3",
  "Lean Democrat"     = "#A9BED6",
  "Independent"       = "#DFDFDF",
  "Lean Republican"   = "#FFA3A3",
  "Weak Republican"   = "#FF5E5E",
  "Strong Republican" = "#E10F0F"
)

# Long + cumulative ranges (x0/x1) for geom_rect
long <- df %>%
  pivot_longer(all_of(cats), names_to = "category", values_to = "value") %>%
  mutate(
    outlet = factor(outlet, levels = df$outlet),
    category = factor(category, levels = cats)
  ) %>%
  group_by(outlet) %>%
  arrange(category, .by_group = TRUE) %>%
  mutate(
    x1 = cumsum(value),
    x0 = x1 - value,
    mid = (x0 + x1) / 2
  ) %>%
  ungroup()

# Labels inside only Fox News and MSNBC selected segments
seg_labels <- long %>%
  mutate(
    segLabel = case_when(
      outlet == "Fox News" & category == "Lean Republican"   ~ "Lean",
      outlet == "Fox News" & category == "Weak Republican"   ~ "Weak",
      outlet == "Fox News" & category == "Strong Republican" ~ "Strong",
      outlet == "MSNBC"   & category == "Strong Democrat"    ~ "Strong",
      outlet == "MSNBC"   & category == "Weak Democrat"      ~ "Weak",
      outlet == "MSNBC"   & category == "Lean Democrat"      ~ "Lean",
      TRUE ~ ""
    )
  ) %>%
  filter(segLabel != "")

# Group headers above bars
headers <- tibble::tibble(
  label = c("Democrat", "Independent", "Republican"),
  x = c(12, 38, 98),
  y = c("Fox News", "Fox News", "Fox News"),
  hjust = c(0, 0.5, 1),
  col = c("#1E5D99", "#7A7A7A", "#E10F0F")
) %>%
  mutate(y = factor(y, levels = levels(long$outlet)))

ggplot() +
  # stacked rectangles
  geom_rect(
    data = long,
    aes(
      xmin = x0, xmax = x1,
      ymin = as.numeric(outlet) - 0.32,
      ymax = as.numeric(outlet) + 0.32,
      fill = category
    ),
    color = NA
  ) +
  # segment labels (white)
  geom_text(
    data = seg_labels,
    aes(x = mid, y = outlet, label = segLabel),
    color = "white",
    size = 7,
    fontface = "bold",
    family = "sans"
  ) +
  # Democrat / Independent / Republican headers (above plot)
  geom_text(
    data = headers,
    aes(x = x, y = y, label = label, hjust = hjust),
    inherit.aes = FALSE,
    color = headers$col,
    size = 8,
    fontface = "bold",
    family = "sans",
    vjust = -2.2
  ) +
  scale_fill_manual(values = palette, guide = "none") +
  scale_x_continuous(
    limits = c(0, 100),
    breaks = c(0, 20, 40, 60, 80, 100),
    expand = c(0, 0)
  ) +
  scale_y_discrete(expand = expansion(mult = c(0.1, 0.25))) +
  labs(
    title = "Share of total audience, %",
    subtitle = "Who watch at least eight hours per month",
    x = NULL, y = NULL
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid = element_blank(),

    # Title block (top-left) with added space
    plot.title = element_text(size = 22, face = "bold", hjust = 0),
    plot.subtitle = element_text(size = 14, hjust = 0, margin = margin(t = 6)),
    plot.margin = margin(t = 20, r = 30, b = 20, l = 10),

    # Left labels look like the original (big, black)
    axis.text.y = element_text(size = 16, color = "black"),
    axis.text.x = element_text(size = 14, color = "black"),
    axis.ticks.x = element_line(color = "black", linewidth = 0.8),
    axis.ticks.length.x = grid::unit(8, "pt"),
    axis.line.x = element_line(color = "black", linewidth = 0.8)
  )

