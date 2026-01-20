library(ggplot2)
library(dplyr)
library(tibble)

df <- tibble::tribble(
  ~president,       ~party,        ~day, ~orders,
  "Joe Biden",      "Democrat",        0,      9,
  "Joe Biden",      "Democrat",        1,     15,
  "Joe Biden",      "Democrat",        2,     18,
  "Joe Biden",      "Democrat",        3,     20,
  "Joe Biden",      "Democrat",        5,     22,
  "Joe Biden",      "Democrat",        6,     24,
  "Joe Biden",      "Democrat",       10,     25,
  "Joe Biden",      "Democrat",       12,     28,
  "Joe Biden",      "Democrat",       20,     29,
  "Joe Biden",      "Democrat",       24,     30,
  "Joe Biden",      "Democrat",       27,     31,
  "Joe Biden",      "Democrat",       33,     32,
  "Joe Biden",      "Democrat",       38,     34,
  "Joe Biden",      "Democrat",       46,     36,
  "Joe Biden",      "Democrat",       47,     37,
  "Joe Biden",      "Democrat",       70,     38,
  "Joe Biden",      "Democrat",       78,     39,
  "Joe Biden",      "Democrat",       85,     40,
  "Joe Biden",      "Democrat",      100,     40,

  "Donald Trump",   "Republican",      0,      1,
  "Donald Trump",   "Republican",      3,      2,
  "Donald Trump",   "Republican",      7,      4,
  "Donald Trump",   "Republican",     12,      6,
  "Donald Trump",   "Republican",     18,      7,
  "Donald Trump",   "Republican",     20,     12,
  "Donald Trump",   "Republican",     37,     14,
  "Donald Trump",   "Republican",     45,     16,
  "Donald Trump",   "Republican",     52,     15,
  "Donald Trump",   "Republican",     60,     16,
  "Donald Trump",   "Republican",     67,     19,
  "Donald Trump",   "Republican",     70,     23,
  "Donald Trump",   "Republican",     86,     24,
  "Donald Trump",   "Republican",     90,     25,
  "Donald Trump",   "Republican",     94,     27,
  "Donald Trump",   "Republican",     96,     29,
  "Donald Trump",   "Republican",     97,     31,
  "Donald Trump",   "Republican",     98,     32,
  "Donald Trump",   "Republican",    100,     33,

  "Barack Obama",   "Democrat",        0,      1,
  "Barack Obama",   "Democrat",        2,      4,
  "Barack Obama",   "Democrat",        7,      8,
  "Barack Obama",   "Democrat",       15,     12,
  "Barack Obama",   "Democrat",       30,     13,
  "Barack Obama",   "Democrat",       50,     15,
  "Barack Obama",   "Democrat",       79,     18,
  "Barack Obama",   "Democrat",      100,     19,

  "George W. Bush", "Republican",      0,      0,
  "George W. Bush", "Republican",     70,      7,
  "George W. Bush", "Republican",     76,     10,
  "George W. Bush", "Republican",    100,     11,

  "Other A",        "Other",           0,      0,
  "Other A",        "Other",          10,      1,
  "Other A",        "Other",          20,      2,
  "Other A",        "Other",          30,      6,
  "Other A",        "Other",          45,     10,
  "Other A",        "Other",          60,     14,
  "Other A",        "Other",          80,     19,
  "Other A",        "Other",          95,     21,
  "Other A",        "Other",         100,     21,

  "Other B",        "Other",           0,      0,
  "Other B",        "Other",           8,      1,
  "Other B",        "Other",          16,      2,
  "Other B",        "Other",          25,      4,
  "Other B",        "Other",          40,      6,
  "Other B",        "Other",          55,      9,
  "Other B",        "Other",          70,     12,
  "Other B",        "Other",          90,     15,
  "Other B",        "Other",         100,     16,

  "Other C",        "Other",           0,      0,
  "Other C",        "Other",          12,      1,
  "Other C",        "Other",          22,      3,
  "Other C",        "Other",          35,      5,
  "Other C",        "Other",          50,      8,
  "Other C",        "Other",          62,     12,
  "Other C",        "Other",          78,     16,
  "Other C",        "Other",          92,     19,
  "Other C",        "Other",         100,     22,

  "Other D",        "Other",           0,      0,
  "Other D",        "Other",           6,      1,
  "Other D",        "Other",          14,      2,
  "Other D",        "Other",          28,      5,
  "Other D",        "Other",          44,      8,
  "Other D",        "Other",          58,     11,
  "Other D",        "Other",          66,     12,
  "Other D",        "Other",          82,     18,
  "Other D",        "Other",         100,     18,

  "Other E",        "Other",           0,      0,
  "Other E",        "Other",           5,      1,
  "Other E",        "Other",          18,      2,
  "Other E",        "Other",          33,      4,
  "Other E",        "Other",          52,      7,
  "Other E",        "Other",          64,      9,
  "Other E",        "Other",          74,     10,
  "Other E",        "Other",          90,     12,
  "Other E",        "Other",         100,     13,

  "Other F",        "Other",           0,      0,
  "Other F",        "Other",           9,      1,
  "Other F",        "Other",          21,      3,
  "Other F",        "Other",          30,      4,
  "Other F",        "Other",          48,      6,
  "Other F",        "Other",          65,     11,
  "Other F",        "Other",          70,     13,
  "Other F",        "Other",          95,     15,
  "Other F",        "Other",         100,     15
)

col_map <- c(Democrat = "#5095D2", Republican = "#E5B5AA", Other = "#D0D0D0")
highlight <- c("Joe Biden", "Donald Trump", "Barack Obama", "George W. Bush")

end_dots <- df %>%
  filter(day == 100, president %in% highlight) %>%
  mutate(size = ifelse(president == "Joe Biden", 170, 120))

series_style <- df %>%
  distinct(president, party) %>%
  mutate(
    lw = case_when(
      party == "Other" ~ 2.0,
      president == "Joe Biden" ~ 4.0,
      TRUE ~ 2.5
    ),
    a = ifelse(party == "Other", 0.85, 1.0)
  )

df2 <- df %>% left_join(series_style, by = c("president", "party"))

ggplot(df2, aes(x = day, y = orders, group = president, color = party)) +
  geom_step(aes(linewidth = lw, alpha = a), direction = "hv") +
  geom_point(
    data = end_dots,
    aes(x = day, y = orders, color = party, size = size),
    inherit.aes = FALSE
  ) +
  scale_color_manual(values = col_map, breaks = c("Democrat", "Republican")) +
  scale_alpha_identity() +
  scale_linewidth_identity() +
  scale_size_identity() +
  scale_x_continuous(
    limits = c(0, 100),
    breaks = seq(0, 100, 10),
    labels = function(x) ifelse(x == 0, "0 days", as.character(x)),
    expand = expansion(mult = 0)
  ) +
  scale_y_continuous(
    limits = c(0, 42),
    breaks = c(0, 10, 20, 30, 40),
    expand = expansion(mult = 0)
  ) +
  ggtitle("Cumulative executive orders in the first 100 days of each presidency") +
  theme_minimal() +
  theme(
    plot.title.position = "plot",
    plot.title = element_text(size = 22, face = "bold", color = "#222", margin = margin(b = 18)),
    legend.position = c(0.12, 1.04),
    legend.justification = c(0, 1),
    legend.direction = "horizontal",
    legend.title = element_blank(),
    legend.text = element_text(size = 18, color = "#333"),
    legend.key = element_blank(),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#E6E6E6", linewidth = 1),
    axis.title = element_blank(),
    axis.text = element_text(size = 14, color = "#333"),
    axis.ticks.x = element_line(color = "#333"),
    axis.ticks.length.x = unit(6, "pt"),
    axis.line.x = element_line(color = "#333"),
    axis.ticks.y = element_blank(),
    axis.line.y = element_blank(),
    plot.margin = margin(t = 70, r = 160, b = 55, l = 55, unit = "pt")
  )

