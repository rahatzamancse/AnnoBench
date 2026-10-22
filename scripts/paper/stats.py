"""Statistics for the paper report: bootstrap intervals, paired tests, agreement, and ART ANOVA."""

import itertools

import numpy as np
import pandas as pd
from scipy import stats
from statsmodels.stats.anova import AnovaRM

RNG_SEED = 2026
N_BOOT = 10000


def cluster_bootstrap(values: pd.Series, clusters: pd.Series, n_boot: int = N_BOOT) -> tuple[float, float, float]:
    """Mean and 95% percentile interval, resampling whole clusters (tasks) with replacement."""
    grouped = values.groupby(clusters.values)
    sums = grouped.sum().to_numpy(dtype=float)
    counts = grouped.count().to_numpy(dtype=float)
    rng = np.random.default_rng(RNG_SEED)
    draws = rng.integers(0, len(sums), size=(n_boot, len(sums)))
    boot = sums[draws].sum(axis=1) / counts[draws].sum(axis=1)
    lo, hi = np.percentile(boot, [2.5, 97.5])
    return float(values.mean()), float(lo), float(hi)


def holm(pvalues: list[float]) -> list[float]:
    order = np.argsort(pvalues)
    adjusted = np.empty(len(pvalues))
    running = 0.0
    for rank, i in enumerate(order):
        running = max(running, (len(pvalues) - rank) * pvalues[i])
        adjusted[i] = min(1.0, running)
    return adjusted.tolist()


def minimum_detectable_difference(d: np.ndarray, power: float = 0.8, alpha: float = 0.05) -> float:
    """Smallest mean paired difference a two-sided test detects with *power*, given the observed spread."""
    z = stats.norm.ppf(1 - alpha / 2) + stats.norm.ppf(power)
    return float(z * np.std(d, ddof=1) / np.sqrt(len(d)))


def wilcoxon(a: np.ndarray, b: np.ndarray) -> dict:
    """Wilcoxon signed-rank test (zero differences dropped) with matched-pairs rank-biserial r."""
    d = np.asarray(a, dtype=float) - np.asarray(b, dtype=float)
    nonzero = d[d != 0]
    mdd = minimum_detectable_difference(d) if len(d) > 1 else np.nan
    if len(nonzero) == 0:
        return {"n": len(d), "nonzero": 0, "W": np.nan, "p": 1.0, "r": 0.0, "mean_diff": 0.0, "mdd": mdd}
    res = stats.wilcoxon(nonzero)
    ranks = stats.rankdata(np.abs(nonzero))
    r = (ranks[nonzero > 0].sum() - ranks[nonzero < 0].sum()) / ranks.sum()
    return {"n": len(d), "nonzero": len(nonzero), "W": float(res.statistic), "p": float(res.pvalue), "r": float(r),
            "mean_diff": float(d.mean()), "mdd": mdd}


def friedman(table: pd.DataFrame) -> dict:
    """Friedman test over the columns of *table* (rows are blocks), with Kendall's W."""
    table = table.dropna()
    n, k = table.shape
    if n < 2 or (table.nunique(axis=1) <= 1).all():
        return {"n": n, "k": k, "chi2": 0.0, "p": 1.0, "W": 0.0}
    res = stats.friedmanchisquare(*[table[c].to_numpy() for c in table.columns])
    return {"n": n, "k": k, "chi2": float(res.statistic), "p": float(res.pvalue), "W": float(res.statistic / (n * (k - 1)))}


def cohen_kappa(a: np.ndarray, b: np.ndarray, weights: str | None = None, categories=(0, 1, 2, 3)) -> float:
    k = len(categories)
    index = {c: i for i, c in enumerate(categories)}
    observed = np.zeros((k, k))
    for x, y in zip(a, b):
        observed[index[int(x)], index[int(y)]] += 1
    observed /= observed.sum()
    expected = np.outer(observed.sum(axis=1), observed.sum(axis=0))
    i, j = np.indices((k, k))
    w = (i != j).astype(float) if weights is None else ((i - j) / (k - 1)) ** 2
    denominator = (w * expected).sum()
    return float(1 - (w * observed).sum() / denominator) if denominator else 1.0


def spearman(a, b) -> float:
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    if len(a) < 3 or np.ptp(a) == 0 or np.ptp(b) == 0:
        return np.nan
    return float(stats.spearmanr(a, b).statistic)


def _effect(df: pd.DataFrame, dv: str, terms: tuple[str, ...]) -> pd.Series:
    """Estimated effect of *terms* (main effect or interaction) for every row, by inclusion-exclusion of marginal means."""
    effect = pd.Series(0.0, index=df.index)
    for size in range(len(terms) + 1):
        for subset in itertools.combinations(terms, size):
            sign = (-1) ** (len(terms) - size)
            means = df.groupby(list(subset))[dv].transform("mean") if subset else pd.Series(df[dv].mean(), index=df.index)
            effect += sign * means
    return effect


def art_anova(df: pd.DataFrame, dv: str, subject: str, factors: list[str]) -> pd.DataFrame:
    """Aligned rank transform (Wobbrock et al. 2011) with a repeated-measures ANOVA on the aligned ranks.

    *df* must hold exactly one observation per subject and factor-level combination.
    """
    residual = df[dv] - df.groupby(factors)[dv].transform("mean")
    rows = []
    for size in range(1, len(factors) + 1):
        for terms in itertools.combinations(factors, size):
            aligned = df.assign(_rank=stats.rankdata(residual + _effect(df, dv, terms)))
            table = AnovaRM(aligned, "_rank", subject, within=factors).fit().anova_table
            row = table.loc[":".join(terms)]
            f, df1, df2 = float(row["F Value"]), float(row["Num DF"]), float(row["Den DF"])
            rows.append({
                "effect": " x ".join(terms),
                "F": f,
                "df1": df1,
                "df2": df2,
                "p": float(row["Pr > F"]),
                "partial_eta2": f * df1 / (f * df1 + df2),
            })
    return pd.DataFrame(rows)
