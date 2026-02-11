# Replicate the chart in ggplot2 (no annotations), using synthetic data
# Packages: ggplot2, dplyr, tidyr
suppressPackageStartupMessages({
  library(ggplot2)
  library(dplyr)
  library(tidyr)
})

# ---------- Data (synthetic, same logic as the D3/Vega transforms) ----------
years <- 1956:2023

clamp_min <- function(x, m) pmax(m, x)

df <- tibble(year = years) %>%
  mutate(
    bEnglish = ifelse(year < 1965,
                      6 + 2.5*sin(year*1.7),
                      ifelse(year < 1973,
                             12 + 4*sin(year*1.35) + 2*cos(year*0.9),
                             ifelse(year < 1977,
                                    32 + 10*sin(year*1.15) + 8*cos(year*0.7),
                                    ifelse(year < 1999,
                                           9 + 3*sin(year*1.4) + 2*cos(year*0.55),
                                           62 + 12*sin(year*0.85) + 10*cos(year*0.33))))),
    bPartly = ifelse(year < 1973,
                     ifelse(year < 1965, 0, 1.5 + 1.5*cos(year*1.1)),
                     ifelse(year < 1999,
                            2 + 1.2*sin(year*1.25) + 0.8*cos(year*0.6),
                            16 + 7*cos(year*0.55) + 3*sin(year*0.95))),
    bFrench = ifelse(year < 1965,
                     34 + 10*cos(year*0.65) + 6*sin(year*1.1),
                     ifelse(year < 1977,
                            26 + 8*cos(year*0.7) + 5*sin(year*1.05),
                            ifelse(year < 1999,
                                   13 + 4*cos(year*0.8) + 3*sin(year*1.3),
                                   5 + 2.2*cos(year*0.9) + 1.2*sin(year*1.15)))),
    bGerman = ifelse(year < 1965,
                     22 + 7*sin(year*0.75) + 5*cos(year*1.05),
                     ifelse(year < 1977,
                            18 + 6*sin(year*0.7) + 4*cos(year*0.95),
                            ifelse(year < 1999,
                                   15 + 5*sin(year*0.9) + 3*cos(year*1.2),
                                   3.5 + 1.7*sin(year*0.8) + 1.2*cos(year*0.5)))),
    bOther = ifelse(year < 1965,
                    28 + 6*sin(year*0.55) + 5*cos(year*0.85),
                    ifelse(year < 1977,
                           22 + 5*sin(year*0.6) + 4*cos(year*0.9),
                           ifelse(year < 1999,
                                  60 + 10*sin(year*0.45) + 7*cos(year*0.7),
                                  14 + 4*sin(year*0.5) + 4*cos(year*0.8))))
  ) %>%
  mutate(
    bEnglish = clamp_min(bEnglish, 0.2),
    bPartly  = clamp_min(bPartly, 0.0),
    bFrench  = clamp_min(bFrench, 0.2),
    bGerman  = clamp_min(bGerman, 0.2),
    bOther   = clamp_min(bOther, 0.2),
    total = bEnglish + bPartly + bFrench + bGerman + bOther,
    English = 100*bEnglish/total,
    `Partly English` = 100*bPartly/total,
    French = 100*bFrench/total,
    German = 100*bGerman/total,
    Other  = 100*bOther/total
  ) %>%
  select(year, English, `Partly English`, French, German, Other) %>%
  pivot_longer(-year, names_to = "language", values_to = "value")

df$language <- factor(df$language,
                      levels = c("English", "Partly English", "French", "German", "Other"))

# ---------- Styling ----------
cols <- c(
  "English" = "#1f5f9a",
  "Partly English" = "#3ec1d6",
  "French" = "#b1003a",
  "German" = "#e4a3a3",
  "Other" = "#e9e4db"
)

# X tick labels to match the figure
x_breaks <- c(1956, 1960, 1965, 1970, 1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2023)
x_labels <- function(x) {
  ifelse(x == 1956, "1956",
         ifelse(x == 2000, "2000",
                ifelse(x == 2020, "20*",
                       substr(as.character(x), 3, 4))))
}

# ---------- Plot ----------
p <- ggplot(df, aes(x = factor(year), y = value, fill = language)) +
  geom_col(width = 1, color = NA) +
  scale_fill_manual(values = cols, drop = FALSE) +
  scale_y_continuous(
    limits = c(0, 100),
    breaks = c(0, 25, 50, 75, 100),
    position = "right",
    expand = c(0, 0)
  ) +
  scale_x_discrete(
    breaks = as.character(x_breaks),
    labels = x_labels(x_breaks),
    expand = c(0, 0)
  ) +
  labs(
    title = "Anglovision",
    subtitle = "Eurovision final songs by language, %",
    x = NULL,
    y = NULL
  ) +
  coord_cartesian(clip = "off") +
  theme_minimal(base_family = "sans", base_size = 16) +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "#f1ede5", color = NA),

    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#d6d6d6", linewidth = 0.8),

    axis.text.x = element_text(size = 14, color = "#111", margin = margin(t = 8)),
    axis.ticks.x = element_line(color = "#111", linewidth = 0.8),
    axis.ticks.length.x = unit(6, "pt"),
    axis.text.y = element_text(size = 14, color = "#111", margin = margin(l = 8)),
    axis.ticks.y = element_blank(),

    axis.line = element_blank(),

    legend.position = "top",
    legend.direction = "horizontal",
    legend.title = element_blank(),
    legend.text = element_text(size = 14, color = "#111"),
    legend.key = element_rect(fill = NA, color = NA),
    legend.key.size = unit(8, "mm"),

    plot.title = element_text(size = 26, face = "bold", color = "#111", hjust = 0),
    plot.subtitle = element_text(size = 18, color = "#111", hjust = 0, margin = margin(b = 12)),

    plot.margin = margin(t = 20, r = 40, b = 40, l = 20)
  )

print(p)

# Optional: add footnotes (placed below plot area)
# Requires grid for precise placement
# (kept minimal so it runs everywhere)

