"""
Centralized scoring rubrics for all evaluation methods.

This module is the single source of truth for scoring questions, keywords,
and total scores per task type. All evaluation methods (VLM judge, manual
evaluation, revisit export, etc.) read from here.
"""

from typing import Any

SCORING_RUBRICS: dict[str, list[dict]] = {
    "qa": [
        {
            "question": "How good is the answer?",
            "total_score": 10,
            "keyword": "Score",
        },
    ],
    "annotation": [
        {
            "question": "Is the annotation targeting the right visual element and correctly placed?",
            "total_score": 3,
            "keyword": "Precise",
            "scoring_instructions": (
                "0 -> Not applicable/missing annotation/syntax error;\n"
                "1 -> Wrong location/target entirely;\n"
                "2 -> Correct element but imprecise placement;\n"
                "3 -> Correct element and precise placement\n"
            ),
        },
        {
            "question": "Is the annotation clearly visible without overlap or blurriness?",
            "total_score": 3,
            "keyword": "Visible",
            "scoring_instructions": (
                "0 -> Not applicable/missing annotation/syntax error;\n"
                "1 -> Severe occlusion (cannot interpret);\n"
                "2 -> Readable but overlaps or suboptimal placement;\n"
                "3 -> Fully readable and clearly separated\n"
            ),
        },
        {
            "question": "Is the annotation relevant and accurate for the annotation task?",
            "total_score": 3,
            "keyword": "Relevant",
            "scoring_instructions": (
                "0 -> Not applicable/missing annotation/syntax error;\n"
                "1 -> The content of the annotation is wrong (wrong text/label, different shape of enclosure, wrong direction arrow etc.); \n"
                "2 -> Small errors like a symbol is wrong, but still conveys the meaning; \n"
                "3 -> Annotation content is exactly what is asked\n"
            ),
        },
        {
            "question": "Is the original chart preserved while adding these annotations?",
            "total_score": 3,
            "keyword": "Preservant",
            "scoring_instructions": (
                "0 -> Syntax error/generating totally different image;\n"
                "1 -> Data/encoding changed (chart not usable);\n"
                "2 -> Label/axis or other minor things changed (but chart is not a lie);\n"
                "3 -> Chart is perfectly preserved\n"
            ),
        },
        {
            "question": "Are the annotations stylistically consistent with the original chart design?",
            "total_score": 3,
            "keyword": "Consistent",
            "scoring_instructions": (
                "0 -> Not applicable/missing annotation/syntax error;\n"
                "1 -> Theme is not same (wrong color used, font mismatch) or violates chart style (e.g., color clashes, unreadable font);\n"
                "2 -> Minor inconsistencies but does not harm readability;\n"
                "3 -> Matches chart style conventions (color palette, font, stroke)\n"
            ),
        },
    ],
}


def get_rubric(task_type: str) -> list[dict]:
    """Return the rubric for a task type, defaulting to 'qa'."""
    return SCORING_RUBRICS.get(task_type, SCORING_RUBRICS["qa"])


def get_keywords(task_type: str) -> list[str]:
    """Return the scoring keywords for a task type."""
    return [q["keyword"] for q in get_rubric(task_type)]


def get_max_score_per_question(task_type: str) -> int:
    """Return the max score per question for a task type."""
    return get_rubric(task_type)[0]["total_score"]


def get_max_scores_by_keyword(task_type: str) -> dict[str, int]:
    """Return {keyword: total_score} for each rubric dimension."""
    return {q["keyword"]: q["total_score"] for q in get_rubric(task_type)}


def complete_scores(scores: Any, task_type: str) -> dict[str, float] | None:
    """*scores* as ``{keyword: value}`` when it holds a number within range for
    every rubric dimension of *task_type*, otherwise None."""
    if not isinstance(scores, dict):
        return None
    out: dict[str, float] = {}
    for kw, max_score in get_max_scores_by_keyword(task_type).items():
        value = scores.get(kw)
        if isinstance(value, bool):
            return None
        try:
            number = float(value)
        except (TypeError, ValueError):
            return None
        if not 0 <= number <= max_score:
            return None
        out[kw] = number
    return out
