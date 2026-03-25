#!/usr/bin/env python3
"""TUI for browsing and managing LLMChartBench results."""

import subprocess
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).parent.parent))

from textual.app import App, ComposeResult
from textual.binding import Binding
from textual.containers import Horizontal, Vertical
from textual.screen import ModalScreen, Screen
from textual.widgets import (
    DataTable,
    Footer,
    Header,
    Input,
    Label,
    TabbedContent,
    TabPane,
    Tree,
)
from textual import on, work

from annobench.result_manager import (
    ResultManager,
    _expand_batch_task_index_entries,
    _find_entry_by_config_key,
)

WEBAPP_BASE = "http://localhost:5173"


# ── Helpers ──────────────────────────────────────────────────────────

def fmt_duration(secs: float) -> str:
    if secs < 60:
        return f"{secs:.1f}s"
    if secs < 3600:
        return f"{secs / 60:.1f}m"
    return f"{secs / 3600:.1f}h"


def fmt_score(rubric_avgs: dict[str, float]) -> str:
    if not rubric_avgs:
        return "—"
    avg = sum(rubric_avgs.values()) / len(rubric_avgs)
    return f"{avg:.2f}"


def fmt_timestamp(ts: str) -> str:
    if not ts:
        return "—"
    return ts.replace("T", " ")[:19]


def open_url(url: str) -> None:
    try:
        subprocess.Popen(
            ["xdg-open", url],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except FileNotFoundError:
        pass


# ── Confirm Dialog ───────────────────────────────────────────────────

class ConfirmDialog(ModalScreen[bool]):
    BINDINGS = [
        Binding("y", "confirm", "Yes"),
        Binding("n", "cancel", "No"),
        Binding("escape", "cancel", "Cancel"),
    ]

    DEFAULT_CSS = """
    ConfirmDialog {
        align: center middle;
    }
    ConfirmDialog > Vertical {
        width: 64;
        height: auto;
        border: thick $accent;
        background: $surface;
        padding: 1 2;
    }
    ConfirmDialog .title {
        text-style: bold;
        color: $warning;
    }
    ConfirmDialog .hint {
        color: $text-muted;
    }
    """

    def __init__(self, title: str, message: str) -> None:
        super().__init__()
        self._title = title
        self._message = message

    def compose(self) -> ComposeResult:
        with Vertical():
            yield Label(f"{self._title} {self._message}", classes="title")
            yield Label(r"\[y] Yes  \[n/Esc] No", classes="hint")

    def action_confirm(self) -> None:
        self.dismiss(True)

    def action_cancel(self) -> None:
        self.dismiss(False)


class DeleteRunDialog(ModalScreen[str]):
    """Choice dialog for run deletion / evaluation clearing."""
    BINDINGS = [
        Binding("i", "index_only", "Index only"),
        Binding("r", "with_results", "With results"),
        Binding("v", "clear_vlm", "Clear VLM evals"),
        Binding("m", "clear_manual", "Clear manual evals"),
        Binding("escape,n", "cancel", "Cancel"),
    ]

    DEFAULT_CSS = """
    DeleteRunDialog {
        align: center middle;
    }
    DeleteRunDialog > Vertical {
        width: 72;
        height: auto;
        border: thick $accent;
        background: $surface;
        padding: 1 2;
    }
    DeleteRunDialog .title {
        text-style: bold;
        color: $warning;
    }
    DeleteRunDialog .options {
        color: $text;
    }
    """

    def __init__(self, run_id: str) -> None:
        super().__init__()
        self._run_id = run_id

    def compose(self) -> ComposeResult:
        with Vertical():
            yield Label(f"Run: {self._run_id}", classes="title")
            yield Label(
                r"\[i] Index only  \[r] + Results  "
                r"\[v] Clear VLM  \[m] Clear manual  \[n] Cancel",
                classes="options",
            )

    def action_index_only(self) -> None:
        self.dismiss("index_only")

    def action_with_results(self) -> None:
        self.dismiss("with_results")

    def action_clear_vlm(self) -> None:
        self.dismiss("clear_vlm")

    def action_clear_manual(self) -> None:
        self.dismiss("clear_manual")

    def action_cancel(self) -> None:
        self.dismiss("cancel")


class DeleteTaskDialog(ModalScreen[str]):
    """Choice dialog for task-level deletion / evaluation clearing."""
    BINDINGS = [
        Binding("r", "delete_results", "Delete results"),
        Binding("v", "clear_vlm", "Clear VLM evals"),
        Binding("m", "clear_manual", "Clear manual evals"),
        Binding("escape,n", "cancel", "Cancel"),
    ]

    DEFAULT_CSS = """
    DeleteTaskDialog {
        align: center middle;
    }
    DeleteTaskDialog > Vertical {
        width: 72;
        height: auto;
        border: thick $accent;
        background: $surface;
        padding: 1 2;
    }
    DeleteTaskDialog .title {
        text-style: bold;
        color: $warning;
    }
    DeleteTaskDialog .options {
        color: $text;
    }
    """

    def __init__(self, chart_id: str, task_id: str) -> None:
        super().__init__()
        self._chart_id = chart_id
        self._task_id = task_id

    def compose(self) -> ComposeResult:
        with Vertical():
            yield Label(f"Task: {self._chart_id}/{self._task_id}", classes="title")
            yield Label(
                r"\[r] Delete all results  \[v] Clear VLM  \[m] Clear manual  \[n] Cancel",
                classes="options",
            )

    def action_delete_results(self) -> None:
        self.dismiss("delete_results")

    def action_clear_vlm(self) -> None:
        self.dismiss("clear_vlm")

    def action_clear_manual(self) -> None:
        self.dismiss("clear_manual")

    def action_cancel(self) -> None:
        self.dismiss("cancel")


class DeleteRunTaskDialog(ModalScreen[str]):
    """Choice dialog for a single task result within a run."""
    BINDINGS = [
        Binding("r", "delete_result", "Delete result"),
        Binding("e", "clear_all_evals", "Clear all evals"),
        Binding("v", "clear_vlm", "Clear VLM evals"),
        Binding("m", "clear_manual", "Clear manual evals"),
        Binding("escape,n", "cancel", "Cancel"),
    ]

    DEFAULT_CSS = """
    DeleteRunTaskDialog {
        align: center middle;
    }
    DeleteRunTaskDialog > Vertical {
        width: 76;
        height: auto;
        border: thick $accent;
        background: $surface;
        padding: 1 2;
    }
    DeleteRunTaskDialog .title {
        text-style: bold;
        color: $warning;
    }
    DeleteRunTaskDialog .options {
        color: $text;
    }
    """

    def __init__(self, chart_id: str, task_id: str) -> None:
        super().__init__()
        self._chart_id = chart_id
        self._task_id = task_id

    def compose(self) -> ComposeResult:
        with Vertical():
            yield Label(f"Task: {self._chart_id}/{self._task_id}", classes="title")
            yield Label(
                r"\[r] Delete result  \[e] Clear all evals  "
                r"\[v] Clear VLM  \[m] Clear manual  \[n] Cancel",
                classes="options",
            )

    def action_delete_result(self) -> None:
        self.dismiss("delete_result")

    def action_clear_all_evals(self) -> None:
        self.dismiss("clear_all_evals")

    def action_clear_vlm(self) -> None:
        self.dismiss("clear_vlm")

    def action_clear_manual(self) -> None:
        self.dismiss("clear_manual")

    def action_cancel(self) -> None:
        self.dismiss("cancel")


# ── Task Detail Screen (Tree-based) ─────────────────────────────────

class TaskDetailScreen(Screen):
    BINDINGS = [
        Binding("escape,q,h", "go_back", "Back"),
        Binding("d", "delete_selected", "Delete"),
        Binding("o", "open_in_browser", "Open in browser"),
        Binding("r", "refresh", "Refresh"),
        Binding("j", "cursor_down", "Down", show=False),
        Binding("k", "cursor_up", "Up", show=False),
        Binding("l", "expand_node", "Expand", show=False),
        Binding("g", "cursor_top", "Top", show=False),
        Binding("G", "cursor_bottom", "Bottom", show=False),
    ]

    DEFAULT_CSS = """
    TaskDetailScreen {
        layout: vertical;
    }
    TaskDetailScreen .bar {
        dock: top;
        height: 1;
        background: $accent;
        color: $text;
        padding: 0 1;
    }
    TaskDetailScreen .info {
        height: auto;
        max-height: 3;
        padding: 0 1;
        background: $surface;
    }
    TaskDetailScreen Tree {
        height: 1fr;
    }
    """

    def __init__(
        self, rm: ResultManager, dataset_id: str, chart_id: str, task_id: str
    ) -> None:
        super().__init__()
        self.rm = rm
        self.dataset_id = dataset_id
        self.chart_id = chart_id
        self.task_id = task_id

    def compose(self) -> ComposeResult:
        yield Label(
            f" {self.dataset_id}/{self.chart_id}/{self.task_id}", classes="bar"
        )
        yield Label("", id="task-info", classes="info")
        yield Tree("Entries", id="entries-tree")
        yield Footer()

    def on_mount(self) -> None:
        tree = self.query_one("#entries-tree", Tree)
        tree.show_root = False
        tree.guide_depth = 3
        self._populate()
        tree.focus()

    def _populate(self) -> None:
        task_data = self.rm._load_task_results_file(
            self.dataset_id, self.chart_id, self.task_id
        )
        info_label = self.query_one("#task-info", Label)
        task_type = task_data.get("task_type", "?")
        tags = ", ".join(task_data.get("tags", []))
        n_entries = len(task_data.get("task_results", []))
        info_label.update(
            f"Type: {task_type}  │  Entries: {n_entries}  │  Tags: {tags}"
        )

        tree = self.query_one("#entries-tree", Tree)
        tree.clear()

        for i, entry in enumerate(task_data.get("task_results", [])):
            mi = entry.get("model_info", {})
            bc = entry.get("benchmark_config", {})
            result = entry.get("result", {})
            evaluation = result.get("evaluation", {})
            vlm_evals = entry.get("vlm_evaluations", [])
            manual = result.get("manual_evaluations")

            score_str = str(evaluation.get("score", "—"))
            subscores = evaluation.get("subscores")
            if subscores and isinstance(subscores, dict):
                avg = sum(float(v) for v in subscores.values()) / len(subscores)
                score_str = f"{avg:.1f}"

            error_flag = " ⚠ ERROR" if evaluation.get("error") or result.get("metadata", {}).get("error") else ""
            duration = fmt_duration(result.get("duration_seconds", 0))

            label = (
                f"[{i}] {mi.get('model_name', '?')}  "
                f"{','.join(bc.get('input_types', []))}→{bc.get('output_type', '?')}  "
                f"{bc.get('prompt_level', '?')}  "
                f"score={score_str}  {duration}{error_flag}"
            )
            node = tree.root.add(label, data={"type": "entry", "index": i}, expand=True)

            for vi, ve in enumerate(vlm_evals):
                judge = ve.get("judge_model", {})
                scores = ve.get("scores", {})
                score_parts = " ".join(f"{k[0]}={v}" for k, v in scores.items())
                ts = judge.get("timestamp", "?")[:19]
                vlm_label = (
                    f"VLM: {judge.get('provider', '?')}/{judge.get('model_name', '?')}  "
                    f"@ {ts}  {score_parts}"
                )
                issues = ve.get("issues", [])
                if issues:
                    vlm_label += f"  issues=[{','.join(issues)}]"
                node.add_leaf(vlm_label, data={"type": "vlm", "entry_index": i, "vlm_index": vi})

            if manual:
                for pid, me in manual.items():
                    mer = me.get("manual_evaluation_results", {})
                    responses = mer.get("responses", [])
                    resp_parts = " ".join(f"{r.get('question_id', '?')}={r.get('value', '?')}" for r in responses)
                    man_label = f"Manual: {pid}  {resp_parts}"
                    node.add_leaf(man_label, data={
                        "type": "manual",
                        "entry_index": i,
                        "participant_id": pid,
                        "model_info": mi,
                        "benchmark_config": bc,
                    })

            if not vlm_evals and not manual:
                node.add_leaf("(no evaluations)", data={"type": "none"})

    def _get_selected_data(self) -> dict[str, Any] | None:
        tree = self.query_one("#entries-tree", Tree)
        if tree.cursor_node is None:
            return None
        return tree.cursor_node.data  # type: ignore[return-value]

    def action_go_back(self) -> None:
        self.app.pop_screen()

    def action_cursor_down(self) -> None:
        self.query_one("#entries-tree", Tree).action_cursor_down()

    def action_cursor_up(self) -> None:
        self.query_one("#entries-tree", Tree).action_cursor_up()

    def action_expand_node(self) -> None:
        tree = self.query_one("#entries-tree", Tree)
        node = tree.cursor_node
        if node and not node.is_expanded:
            node.expand()
        else:
            tree.action_cursor_down()

    def action_cursor_top(self) -> None:
        tree = self.query_one("#entries-tree", Tree)
        tree.scroll_home()
        first = tree.root.children
        if first:
            tree.select_node(first[0])

    def action_cursor_bottom(self) -> None:
        tree = self.query_one("#entries-tree", Tree)
        tree.scroll_end()
        last = tree.last_line
        if last >= 0:
            tree.scroll_to(y=last)

    def action_delete_selected(self) -> None:
        data = self._get_selected_data()
        if not data:
            return

        if data["type"] == "entry":
            idx = data["index"]

            def on_confirm(confirmed: bool | None) -> None:
                if confirmed:
                    self.rm.delete_task_result_entry(
                        self.dataset_id, self.chart_id, self.task_id, idx
                    )
                    self.notify(f"Entry #{idx} deleted", severity="warning")
                    self._populate()

            self.app.push_screen(
                ConfirmDialog("Delete entry?", f"Permanently delete entry #{idx} and all its evaluations?"),
                on_confirm,
            )

        elif data["type"] == "vlm":
            ei, vi = data["entry_index"], data["vlm_index"]

            def on_confirm_vlm(confirmed: bool | None) -> None:
                if confirmed:
                    self.rm.remove_vlm_evaluation(
                        self.dataset_id, self.chart_id, self.task_id, ei, vi
                    )
                    self.notify("VLM evaluation deleted", severity="warning")
                    self._populate()

            self.app.push_screen(
                ConfirmDialog("Delete VLM eval?", f"Delete VLM evaluation #{vi} from entry #{ei}?"),
                on_confirm_vlm,
            )

        elif data["type"] == "manual":
            ei = data["entry_index"]
            pid = data["participant_id"]
            mi = data["model_info"]
            bc = data["benchmark_config"]

            def on_confirm_manual(confirmed: bool | None) -> None:
                if confirmed:
                    self.rm.delete_manual_evaluation(
                        self.dataset_id, self.chart_id, self.task_id, mi, bc, pid
                    )
                    self.notify(f"Manual evaluation by {pid} deleted", severity="warning")
                    self._populate()

            self.app.push_screen(
                ConfirmDialog("Delete manual eval?", f"Delete manual evaluation by '{pid}' from entry #{ei}?"),
                on_confirm_manual,
            )

    def action_open_in_browser(self) -> None:
        url = f"{WEBAPP_BASE}/charts/{self.dataset_id}/{self.chart_id}"
        open_url(url)
        self.notify(f"Opening {url}")

    def action_refresh(self) -> None:
        self._populate()
        self.notify("Refreshed")


# ── Run Detail Screen ────────────────────────────────────────────────

class RunDetailScreen(Screen):
    BINDINGS = [
        Binding("escape,q,h", "go_back", "Back"),
        Binding("enter,l", "view_task", "View task"),
        Binding("d", "delete_task_result", "Delete task result"),
        Binding("o", "open_in_browser", "Open in browser"),
        Binding("r", "refresh", "Refresh"),
        Binding("j", "cursor_down", "Down", show=False),
        Binding("k", "cursor_up", "Up", show=False),
        Binding("g", "cursor_top", "Top", show=False),
        Binding("G", "cursor_bottom", "Bottom", show=False),
    ]

    DEFAULT_CSS = """
    RunDetailScreen {
        layout: vertical;
    }
    RunDetailScreen .bar {
        dock: top;
        height: auto;
        max-height: 4;
        background: $accent;
        color: $text;
        padding: 0 1;
    }
    RunDetailScreen DataTable {
        height: 1fr;
    }
    """

    def __init__(self, rm: ResultManager, run_id: str) -> None:
        super().__init__()
        self.rm = rm
        self.run_id = run_id
        self._task_refs: list[dict[str, str]] = []

    def compose(self) -> ComposeResult:
        yield Label("", id="run-info", classes="bar")
        yield DataTable(id="run-tasks-table")
        yield Footer()

    def on_mount(self) -> None:
        self._populate()
        self.query_one("#run-tasks-table", DataTable).focus()

    def _populate(self) -> None:
        from annobench.result_manager import RunNotFoundError
        try:
            run_index = self.rm._load_run_index(self.run_id)
        except RunNotFoundError:
            self.query_one("#run-info", Label).update(f"Run not found: {self.run_id}")
            return

        mi = run_index.get("model_info", {})
        bc = run_index.get("benchmark_config", {})
        summary = run_index.get("summary", {})

        info_parts = [
            f"Run: {self.run_id}",
            f"Model: {mi.get('model_name', '?')}",
            f"Status: {run_index.get('status', '?')}",
            f"Tasks: {summary.get('total_tasks', '?')}",
            f"Duration: {fmt_duration(run_index.get('duration_seconds', 0))}",
            f"Input: {','.join(bc.get('input_types', []))}",
            f"Output: {bc.get('output_type', '?')}",
        ]
        self.query_one("#run-info", Label).update(" │ ".join(info_parts))

        table = self.query_one("#run-tasks-table", DataTable)
        table.clear(columns=True)
        table.cursor_type = "row"
        table.add_columns("#", "Dataset", "Chart", "Task", "Score", "VLM", "Error")

        run_mi = run_index.get("model_info", {})
        run_bc = run_index.get("benchmark_config", {})

        if run_index.get("batch"):
            self._task_refs = _expand_batch_task_index_entries(run_index.get("tasks", []))
        else:
            self._task_refs = [
                {**t, "model_info": run_mi} for t in run_index.get("tasks", [])
            ]
        for i, tref in enumerate(self._task_refs):
            ds = tref["dataset_id"]
            cid = tref["chart_id"]
            tid = tref["task_id"]
            entry_mi = tref.get("model_info") or run_mi

            score_str = "—"
            vlm_str = "—"
            error_str = ""

            task_data = self.rm._load_task_results_file(ds, cid, tid)
            entry = _find_entry_by_config_key(task_data, entry_mi, run_bc)
            if entry:
                result = entry.get("result", {})
                evaluation = result.get("evaluation", {})
                subscores = evaluation.get("subscores")
                if subscores and isinstance(subscores, dict):
                    avg = sum(float(v) for v in subscores.values()) / len(subscores)
                    score_str = f"{avg:.1f}"
                elif evaluation.get("score") is not None:
                    score_str = str(evaluation["score"])
                vlm_evals = entry.get("vlm_evaluations", [])
                if vlm_evals:
                    s = vlm_evals[0].get("scores", {})
                    if s:
                        avg = sum(s.values()) / len(s)
                        vlm_str = f"{len(vlm_evals)}× avg={avg:.1f}"
                if evaluation.get("error"):
                    error_str = "⚠"

            table.add_row(str(i), ds, cid, tid, score_str, vlm_str, error_str, key=str(i))

    def _get_selected_ref(self) -> dict | None:
        table = self.query_one("#run-tasks-table", DataTable)
        if table.row_count == 0:
            return None
        row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
        if row_key.value is None:
            return None
        idx = int(row_key.value)
        if idx < len(self._task_refs):
            return self._task_refs[idx]
        return None

    def action_go_back(self) -> None:
        self.app.pop_screen()

    def action_cursor_down(self) -> None:
        self.query_one("#run-tasks-table", DataTable).action_cursor_down()

    def action_cursor_up(self) -> None:
        self.query_one("#run-tasks-table", DataTable).action_cursor_up()

    def action_cursor_top(self) -> None:
        table = self.query_one("#run-tasks-table", DataTable)
        table.move_cursor(row=0)

    def action_cursor_bottom(self) -> None:
        table = self.query_one("#run-tasks-table", DataTable)
        table.move_cursor(row=table.row_count - 1)

    def action_view_task(self) -> None:
        ref = self._get_selected_ref()
        if ref:
            self.app.push_screen(
                TaskDetailScreen(self.rm, ref["dataset_id"], ref["chart_id"], ref["task_id"])
            )

    def on_data_table_row_selected(self, event: DataTable.RowSelected) -> None:
        if event.row_key.value is None:
            return
        idx = int(event.row_key.value)
        if idx < len(self._task_refs):
            ref = self._task_refs[idx]
            self.app.push_screen(
                TaskDetailScreen(self.rm, ref["dataset_id"], ref["chart_id"], ref["task_id"])
            )

    def action_open_in_browser(self) -> None:
        ref = self._get_selected_ref()
        if ref:
            url = f"{WEBAPP_BASE}/charts/{ref['dataset_id']}/{ref['chart_id']}"
            open_url(url)
            self.notify(f"Opening {url}")

    def action_delete_task_result(self) -> None:
        ref = self._get_selected_ref()
        if ref is None:
            return
        ds, cid, tid = ref["dataset_id"], ref["chart_id"], ref["task_id"]
        run_index = self.rm._load_run_index(self.run_id)
        run_mi = run_index.get("model_info", {})
        run_bc = run_index.get("benchmark_config", {})
        entry_mi = ref.get("model_info") or run_mi
        task_data = self.rm._load_task_results_file(ds, cid, tid)
        entry = _find_entry_by_config_key(task_data, entry_mi, run_bc)
        if not entry:
            self.notify("Entry not found in results.json", severity="error")
            return
        entry_idx = task_data["task_results"].index(entry)

        def on_choice(choice: str | None) -> None:
            if choice is None or choice == "cancel":
                return
            if choice == "clear_vlm":
                self.rm.clear_vlm_evaluations(ds, cid, tid, entry_idx)
                self.notify(f"Cleared VLM evals: {cid}/{tid}", severity="warning")
                self._populate()
                return
            if choice == "clear_manual":
                td = self.rm._load_task_results_file(ds, cid, tid)
                entries = td.get("task_results", [])
                if entry_idx < len(entries):
                    entries[entry_idx]["manual_evaluations"] = {}
                    self.rm._save_task_results_file(ds, cid, tid, td)
                self.notify(f"Cleared manual evals: {cid}/{tid}", severity="warning")
                self._populate()
                return
            if choice == "clear_all_evals":
                self.rm.clear_vlm_evaluations(ds, cid, tid, entry_idx)
                td = self.rm._load_task_results_file(ds, cid, tid)
                entries = td.get("task_results", [])
                if entry_idx < len(entries):
                    entries[entry_idx]["manual_evaluations"] = {}
                    self.rm._save_task_results_file(ds, cid, tid, td)
                self.notify(f"Cleared all evals: {cid}/{tid}", severity="warning")
                self._populate()
                return
            self.rm.delete_task_result_entry(ds, cid, tid, entry_idx)
            self.notify(f"Deleted result: {cid}/{tid}", severity="warning")
            self._populate()

        self.app.push_screen(DeleteRunTaskDialog(cid, tid), on_choice)

    def action_refresh(self) -> None:
        self._populate()
        self.notify("Refreshed")


# ── Main App ─────────────────────────────────────────────────────────

class ResultsBrowserApp(App):
    TITLE = "LLMChartBench Results Browser"
    CSS = """
    Screen {
        background: $background;
    }
    TabbedContent {
        height: 1fr;
    }
    .search-bar {
        dock: top;
        height: 3;
        padding: 0 1;
        background: $surface;
    }
    .search-bar Input {
        width: 1fr;
    }
    .search-bar Label {
        width: auto;
        padding: 1 1 0 0;
        color: $text-muted;
    }
    DataTable {
        height: 1fr;
    }
    .status-bar {
        dock: bottom;
        height: 1;
        background: $panel;
        color: $text-muted;
        padding: 0 1;
    }
    """

    BINDINGS = [
        Binding("1", "tab_runs", "Runs", show=True),
        Binding("2", "tab_tasks", "Tasks", show=True),
        Binding("3", "tab_errors", "Errors", show=True),
        Binding("4", "tab_manual", "Manual", show=True),
        Binding("5", "tab_vlm", "VLM", show=True),
        Binding("slash", "focus_search", "/Search", show=True),
        Binding("r", "refresh_all", "Refresh", show=True),
        Binding("o", "open_in_browser", "Open", show=True),
        Binding("j", "vim_down", "Down", show=False),
        Binding("k", "vim_up", "Up", show=False),
        Binding("l", "vim_enter", "Enter", show=False),
        Binding("g", "vim_top", "Top", show=False),
        Binding("G", "vim_bottom", "Bottom", show=False),
        Binding("escape", "focus_table", "Focus table", show=False),
        Binding("q", "quit", "Quit"),
    ]

    def __init__(self) -> None:
        super().__init__()
        self.rm = ResultManager()
        self._runs_data: list = []
        self._tasks_data: list = []
        self._errors_data: list = []
        self._manual_data: list[dict] = []
        self._vlm_data: list[dict] = []

    def compose(self) -> ComposeResult:
        yield Header()
        with TabbedContent("Runs", "Tasks", "Errors", "Manual", "VLM Judge", id="tabs"):
            with TabPane("Runs", id="tab-runs"):
                with Horizontal(classes="search-bar"):
                    yield Label("🔍")
                    yield Input(placeholder="Filter runs (model name, run id...)", id="runs-search")
                yield DataTable(id="runs-table")
                yield Label("", id="runs-status", classes="status-bar")
            with TabPane("Tasks", id="tab-tasks"):
                with Horizontal(classes="search-bar"):
                    yield Label("🔍")
                    yield Input(placeholder="Filter tasks (chart id, task id, dataset...)", id="tasks-search")
                yield DataTable(id="tasks-table")
                yield Label("", id="tasks-status", classes="status-bar")
            with TabPane("Errors", id="tab-errors"):
                with Horizontal(classes="search-bar"):
                    yield Label("🔍")
                    yield Input(placeholder="Filter errors...", id="errors-search")
                yield DataTable(id="errors-table")
                yield Label("", id="errors-status", classes="status-bar")
            with TabPane("Manual", id="tab-manual"):
                with Horizontal(classes="search-bar"):
                    yield Label("🔍")
                    yield Input(placeholder="Filter manual evaluations (chart, task, model, participant...)", id="manual-search")
                yield DataTable(id="manual-table")
                yield Label("", id="manual-status", classes="status-bar")
            with TabPane("VLM Judge", id="tab-vlm"):
                with Horizontal(classes="search-bar"):
                    yield Label("🔍")
                    yield Input(placeholder="Filter VLM judge results (chart, task, model, judge...)", id="vlm-search")
                yield DataTable(id="vlm-table")
                yield Label("", id="vlm-status", classes="status-bar")
        yield Footer()

    def on_mount(self) -> None:
        self._setup_runs_table()
        self._setup_tasks_table()
        self._setup_errors_table()
        self._setup_manual_table()
        self._setup_vlm_table()
        self.load_all_data()

    def _setup_runs_table(self) -> None:
        table = self.query_one("#runs-table", DataTable)
        table.cursor_type = "row"
        table.add_columns("Model", "Timestamp", "Tasks", "Charts", "Status", "Input", "Output", "Avg Score", "Duration")

    def _setup_tasks_table(self) -> None:
        table = self.query_one("#tasks-table", DataTable)
        table.cursor_type = "row"
        table.add_columns("Dataset", "Chart", "Task", "Entries", "VLM", "Manual", "Models")

    def _setup_errors_table(self) -> None:
        table = self.query_one("#errors-table", DataTable)
        table.cursor_type = "row"
        table.add_columns("#", "Dataset", "Chart", "Task", "Model", "Input", "Output", "Error Type")

    def _setup_manual_table(self) -> None:
        table = self.query_one("#manual-table", DataTable)
        table.cursor_type = "row"
        table.add_columns("Dataset", "Chart", "Task", "Model", "Input→Out", "Participant", "Responses", "Submitted")

    def _setup_vlm_table(self) -> None:
        table = self.query_one("#vlm-table", DataTable)
        table.cursor_type = "row"
        table.add_columns("Dataset", "Chart", "Task", "Model", "Input→Out", "Judge", "Scores", "Issues", "Timestamp")

    @work(thread=True)
    def load_all_data(self) -> None:
        self._runs_data = self.rm.list_runs()
        self._tasks_data = self._load_tasks_summary()
        self._errors_data = self.rm.find_error_results()
        manual, vlm = self._load_evaluation_summaries()
        self._manual_data = manual
        self._vlm_data = vlm
        self.app.call_from_thread(self._render_runs, "")
        self.app.call_from_thread(self._render_tasks, "")
        self.app.call_from_thread(self._render_errors, "")
        self.app.call_from_thread(self._render_manual, "")
        self.app.call_from_thread(self._render_vlm, "")
        self.app.call_from_thread(self._focus_active_table)

    def _load_tasks_summary(self) -> list[dict]:
        locations = self.rm.list_all_task_locations()
        summaries = []
        for loc in locations:
            task_data = self.rm._load_task_results_file(
                loc["dataset_id"], loc["chart_id"], loc["task_id"]
            )
            entries = task_data.get("task_results", [])
            if not entries:
                continue
            models = set()
            vlm_count = 0
            manual_count = 0
            for entry in entries:
                mi = entry.get("model_info", {})
                models.add(mi.get("model_name", "?"))
                vlm_count += len(entry.get("vlm_evaluations") or [])
                manual_count += 1 if entry.get("manual_evaluations") else 0
            summaries.append({
                **loc,
                "entry_count": len(entries),
                "models": sorted(models),
                "vlm_count": vlm_count,
                "manual_count": manual_count,
            })
        return summaries

    def _load_evaluation_summaries(self) -> tuple[list[dict], list[dict]]:
        """Scan all task results and collect manual and VLM evaluation entries."""
        manual_rows: list[dict] = []
        vlm_rows: list[dict] = []
        locations = self.rm.list_all_task_locations()
        for loc in locations:
            task_data = self.rm._load_task_results_file(
                loc["dataset_id"], loc["chart_id"], loc["task_id"]
            )
            for entry_idx, entry in enumerate(task_data.get("task_results", [])):
                mi = entry.get("model_info", {})
                bc = entry.get("benchmark_config", {})
                result = entry.get("result", {})
                model_name = mi.get("model_name", "?")
                input_out = f"{','.join(bc.get('input_types', []))}→{bc.get('output_type', '?')}"

                manual_evals = result.get("manual_evaluations") or {}
                for pid, me in manual_evals.items():
                    mer = me.get("manual_evaluation_results", {})
                    responses = mer.get("responses", [])
                    resp_summary = " ".join(
                        f"{r.get('question_id', '?')}={r.get('value', '?')}"
                        for r in responses
                    )
                    submitted = mer.get("submitted_at", "")[:19]
                    manual_rows.append({
                        **loc,
                        "entry_index": entry_idx,
                        "model_name": model_name,
                        "input_out": input_out,
                        "participant_id": pid,
                        "responses": resp_summary or "—",
                        "response_count": len(responses),
                        "submitted_at": submitted or "—",
                        "model_info": mi,
                        "benchmark_config": bc,
                    })

                vlm_evals = entry.get("vlm_evaluations", [])
                for vi, ve in enumerate(vlm_evals):
                    judge = ve.get("judge_model", {})
                    scores = ve.get("scores", {})
                    issues = ve.get("issues", [])
                    score_parts = " ".join(f"{k}={v}" for k, v in scores.items())
                    avg = sum(scores.values()) / len(scores) if scores else 0
                    judge_name = f"{judge.get('provider', '?')}/{judge.get('model_name', '?')}"
                    ts = judge.get("timestamp", "")[:19]
                    issue_str = ",".join(issues) if issues else "—"
                    vlm_rows.append({
                        **loc,
                        "entry_index": entry_idx,
                        "vlm_index": vi,
                        "model_name": model_name,
                        "input_out": input_out,
                        "judge_name": judge_name,
                        "scores": score_parts or "—",
                        "avg_score": avg,
                        "issues": issue_str,
                        "issue_count": len(issues),
                        "timestamp": ts or "—",
                    })

        return manual_rows, vlm_rows

    # ── Render functions ─────────────────────────────────────────────

    def _render_runs(self, query: str) -> None:
        table = self.query_one("#runs-table", DataTable)
        table.clear()
        q = query.lower()
        shown = 0
        for run in self._runs_data:
            text = f"{run.run_id} {run.model_name} {run.timestamp}".lower()
            if q and q not in text:
                continue
            table.add_row(
                run.model_name,
                fmt_timestamp(run.timestamp),
                str(run.total_tasks),
                str(run.charts_count),
                run.status,
                ",".join(run.input_types or []),
                run.output_type or "?",
                fmt_score(run.rubric_averages),
                fmt_duration(run.duration_seconds),
                key=run.run_id,
            )
            shown += 1
        self.query_one("#runs-status", Label).update(
            f" {shown}/{len(self._runs_data)} runs  │  [l] View  [d] Delete  [o] Open"
        )

    def _render_tasks(self, query: str) -> None:
        table = self.query_one("#tasks-table", DataTable)
        table.clear()
        q = query.lower()
        shown = 0
        for i, t in enumerate(self._tasks_data):
            text = f"{t['dataset_id']} {t['chart_id']} {t['task_id']} {' '.join(t['models'])}".lower()
            if q and q not in text:
                continue
            table.add_row(
                t["dataset_id"],
                t["chart_id"],
                t["task_id"],
                str(t["entry_count"]),
                str(t["vlm_count"]),
                str(t["manual_count"]),
                ", ".join(t["models"][:3]) + ("…" if len(t["models"]) > 3 else ""),
                key=str(i),
            )
            shown += 1
        self.query_one("#tasks-status", Label).update(
            f" {shown}/{len(self._tasks_data)} tasks  │  [l] View  [d] Delete all entries  [o] Open"
        )

    def _render_errors(self, query: str) -> None:
        table = self.query_one("#errors-table", DataTable)
        table.clear()
        q = query.lower()
        shown = 0
        for i, err in enumerate(self._errors_data):
            text = f"{err['dataset_id']} {err['chart_id']} {err['task_id']} {err['model_name']}".lower()
            if q and q not in text:
                continue
            error_type = "eval" if err.get("eval_error") else "meta"
            table.add_row(
                str(i),
                err["dataset_id"],
                err["chart_id"],
                err["task_id"],
                err["model_name"],
                ",".join(err.get("input_types", [])),
                err.get("output_type", "?"),
                error_type,
                key=str(i),
            )
            shown += 1
        self.query_one("#errors-status", Label).update(
            f" {shown}/{len(self._errors_data)} errors  │  [d] Delete  [D] Delete ALL errors  [o] Open"
        )

    def _render_manual(self, query: str) -> None:
        table = self.query_one("#manual-table", DataTable)
        table.clear()
        q = query.lower()
        shown = 0
        for i, m in enumerate(self._manual_data):
            text = f"{m['dataset_id']} {m['chart_id']} {m['task_id']} {m['model_name']} {m['participant_id']}".lower()
            if q and q not in text:
                continue
            table.add_row(
                m["dataset_id"],
                m["chart_id"],
                m["task_id"],
                m["model_name"],
                m["input_out"],
                m["participant_id"],
                m["responses"],
                m["submitted_at"],
                key=str(i),
            )
            shown += 1
        self.query_one("#manual-status", Label).update(
            f" {shown}/{len(self._manual_data)} manual evaluations  │  [l] View  [d] Delete  [o] Open"
        )

    def _render_vlm(self, query: str) -> None:
        table = self.query_one("#vlm-table", DataTable)
        table.clear()
        q = query.lower()
        shown = 0
        for i, v in enumerate(self._vlm_data):
            text = f"{v['dataset_id']} {v['chart_id']} {v['task_id']} {v['model_name']} {v['judge_name']}".lower()
            if q and q not in text:
                continue
            table.add_row(
                v["dataset_id"],
                v["chart_id"],
                v["task_id"],
                v["model_name"],
                v["input_out"],
                v["judge_name"],
                v["scores"],
                v["issues"],
                v["timestamp"],
                key=str(i),
            )
            shown += 1
        self.query_one("#vlm-status", Label).update(
            f" {shown}/{len(self._vlm_data)} VLM judge evaluations  │  [l] View  [d] Delete  [o] Open"
        )

    # ── Search handlers ──────────────────────────────────────────────

    @on(Input.Changed, "#runs-search")
    def on_runs_search(self, event: Input.Changed) -> None:
        self._render_runs(event.value)

    @on(Input.Changed, "#tasks-search")
    def on_tasks_search(self, event: Input.Changed) -> None:
        self._render_tasks(event.value)

    @on(Input.Changed, "#errors-search")
    def on_errors_search(self, event: Input.Changed) -> None:
        self._render_errors(event.value)

    @on(Input.Changed, "#manual-search")
    def on_manual_search(self, event: Input.Changed) -> None:
        self._render_manual(event.value)

    @on(Input.Changed, "#vlm-search")
    def on_vlm_search(self, event: Input.Changed) -> None:
        self._render_vlm(event.value)

    # ── Tab switching ────────────────────────────────────────────────

    def action_tab_runs(self) -> None:
        self.query_one("#tabs", TabbedContent).active = "tab-runs"

    def action_tab_tasks(self) -> None:
        self.query_one("#tabs", TabbedContent).active = "tab-tasks"

    def action_tab_errors(self) -> None:
        self.query_one("#tabs", TabbedContent).active = "tab-errors"

    def action_tab_manual(self) -> None:
        self.query_one("#tabs", TabbedContent).active = "tab-manual"

    def action_tab_vlm(self) -> None:
        self.query_one("#tabs", TabbedContent).active = "tab-vlm"

    def _focus_active_table(self) -> None:
        table = self._get_active_table()
        if table:
            table.focus()

    def action_focus_search(self) -> None:
        active = self.query_one("#tabs", TabbedContent).active
        search_map = {
            "tab-runs": "#runs-search",
            "tab-tasks": "#tasks-search",
            "tab-errors": "#errors-search",
            "tab-manual": "#manual-search",
            "tab-vlm": "#vlm-search",
        }
        input_id = search_map.get(active, "#runs-search")
        self.query_one(input_id, Input).focus()

    def action_refresh_all(self) -> None:
        self.rm._invalidate_cache()
        self.load_all_data()
        self.notify("Refreshing data...")

    # ── Vim navigation ───────────────────────────────────────────────

    def _get_active_table(self) -> DataTable | None:
        tab = self._get_active_tab()
        table_map = {
            "tab-runs": "#runs-table",
            "tab-tasks": "#tasks-table",
            "tab-errors": "#errors-table",
            "tab-manual": "#manual-table",
            "tab-vlm": "#vlm-table",
        }
        tid = table_map.get(tab)
        if tid is None:
            return None
        return self.query_one(tid, DataTable)

    def action_focus_table(self) -> None:
        table = self._get_active_table()
        if table:
            table.focus()

    def action_vim_down(self) -> None:
        table = self._get_active_table()
        if table:
            table.focus()
            table.action_cursor_down()

    def action_vim_up(self) -> None:
        table = self._get_active_table()
        if table:
            table.focus()
            table.action_cursor_up()

    def action_vim_top(self) -> None:
        table = self._get_active_table()
        if table:
            table.focus()
            table.move_cursor(row=0)

    def action_vim_bottom(self) -> None:
        table = self._get_active_table()
        if table:
            table.focus()
            table.move_cursor(row=table.row_count - 1)

    def action_vim_enter(self) -> None:
        table = self._get_active_table()
        if table:
            table.focus()
            table.action_select_cursor()

    # ── Open in browser ──────────────────────────────────────────────

    def action_open_in_browser(self) -> None:
        tab = self._get_active_tab()
        if tab == "tab-runs":
            table = self.query_one("#runs-table", DataTable)
            if table.row_count == 0:
                return
            row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
            if row_key.value is None:
                return
            run_id = row_key.value
            url = f"{WEBAPP_BASE}/benchmark?run={run_id}"
            open_url(url)
            self.notify(f"Opening {url}")
        elif tab == "tab-tasks":
            table = self.query_one("#tasks-table", DataTable)
            if table.row_count == 0:
                return
            row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
            if row_key.value is None:
                return
            idx = int(row_key.value)
            if idx < len(self._tasks_data):
                t = self._tasks_data[idx]
                url = f"{WEBAPP_BASE}/charts/{t['dataset_id']}/{t['chart_id']}"
                open_url(url)
                self.notify(f"Opening {url}")
        elif tab == "tab-errors":
            table = self.query_one("#errors-table", DataTable)
            if table.row_count == 0:
                return
            row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
            if row_key.value is None:
                return
            idx = int(row_key.value)
            if idx < len(self._errors_data):
                err = self._errors_data[idx]
                url = f"{WEBAPP_BASE}/charts/{err['dataset_id']}/{err['chart_id']}"
                open_url(url)
                self.notify(f"Opening {url}")
        elif tab == "tab-manual":
            table = self.query_one("#manual-table", DataTable)
            if table.row_count == 0:
                return
            row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
            if row_key.value is None:
                return
            idx = int(row_key.value)
            if idx < len(self._manual_data):
                m = self._manual_data[idx]
                url = f"{WEBAPP_BASE}/charts/{m['dataset_id']}/{m['chart_id']}"
                open_url(url)
                self.notify(f"Opening {url}")
        elif tab == "tab-vlm":
            table = self.query_one("#vlm-table", DataTable)
            if table.row_count == 0:
                return
            row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
            if row_key.value is None:
                return
            idx = int(row_key.value)
            if idx < len(self._vlm_data):
                v = self._vlm_data[idx]
                url = f"{WEBAPP_BASE}/charts/{v['dataset_id']}/{v['chart_id']}"
                open_url(url)
                self.notify(f"Opening {url}")

    # ── Row selection → drill down ───────────────────────────────────

    @on(DataTable.RowSelected, "#runs-table")
    def on_run_selected(self, event: DataTable.RowSelected) -> None:
        run_id = event.row_key.value
        if run_id is None:
            return
        self.push_screen(RunDetailScreen(self.rm, run_id))

    @on(DataTable.RowSelected, "#tasks-table")
    def on_task_selected(self, event: DataTable.RowSelected) -> None:
        if event.row_key.value is None:
            return
        idx = int(event.row_key.value)
        if idx < len(self._tasks_data):
            t = self._tasks_data[idx]
            self.push_screen(
                TaskDetailScreen(self.rm, t["dataset_id"], t["chart_id"], t["task_id"])
            )

    @on(DataTable.RowSelected, "#errors-table")
    def on_error_selected(self, event: DataTable.RowSelected) -> None:
        if event.row_key.value is None:
            return
        idx = int(event.row_key.value)
        if idx < len(self._errors_data):
            err = self._errors_data[idx]
            self.push_screen(
                TaskDetailScreen(self.rm, err["dataset_id"], err["chart_id"], err["task_id"])
            )

    @on(DataTable.RowSelected, "#manual-table")
    def on_manual_selected(self, event: DataTable.RowSelected) -> None:
        if event.row_key.value is None:
            return
        idx = int(event.row_key.value)
        if idx < len(self._manual_data):
            m = self._manual_data[idx]
            self.push_screen(
                TaskDetailScreen(self.rm, m["dataset_id"], m["chart_id"], m["task_id"])
            )

    @on(DataTable.RowSelected, "#vlm-table")
    def on_vlm_selected(self, event: DataTable.RowSelected) -> None:
        if event.row_key.value is None:
            return
        idx = int(event.row_key.value)
        if idx < len(self._vlm_data):
            v = self._vlm_data[idx]
            self.push_screen(
                TaskDetailScreen(self.rm, v["dataset_id"], v["chart_id"], v["task_id"])
            )

    # ── Delete actions (context-sensitive) ───────────────────────────

    def _get_active_tab(self) -> str:
        return self.query_one("#tabs", TabbedContent).active

    def key_d(self) -> None:
        tab = self._get_active_tab()
        if tab == "tab-runs":
            self._delete_run()
        elif tab == "tab-tasks":
            self._delete_task_entries()
        elif tab == "tab-errors":
            self._delete_error()
        elif tab == "tab-manual":
            self._delete_manual_eval()
        elif tab == "tab-vlm":
            self._delete_vlm_eval()

    def key_D(self) -> None:
        tab = self._get_active_tab()
        if tab == "tab-errors":
            self._batch_delete_errors()

    def _delete_run(self) -> None:
        table = self.query_one("#runs-table", DataTable)
        if table.row_count == 0:
            return
        row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
        run_id = row_key.value
        if run_id is None:
            return

        def on_choice(choice: str | None) -> None:
            if choice is None or choice == "cancel":
                return
            if choice == "clear_vlm":
                n = self.rm.clear_run_evaluations(run_id, clear_vlm=True)
                self.notify(f"Cleared VLM evals from {n} entries: {run_id}", severity="warning")
                return
            if choice == "clear_manual":
                n = self.rm.clear_run_evaluations(run_id, clear_manual=True)
                self.notify(f"Cleared manual evals from {n} entries: {run_id}", severity="warning")
                return
            delete_results = choice == "with_results"
            self.rm.delete_run(run_id, delete_results=delete_results)
            self._runs_data = [r for r in self._runs_data if r.run_id != run_id]
            self._render_runs(self.query_one("#runs-search", Input).value)
            label = "Run + results" if delete_results else "Run index"
            self.notify(f"{label} deleted: {run_id}", severity="warning")

        self.push_screen(DeleteRunDialog(run_id), on_choice)

    def _delete_task_entries(self) -> None:
        table = self.query_one("#tasks-table", DataTable)
        if table.row_count == 0:
            return
        row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
        if row_key.value is None:
            return
        idx = int(row_key.value)
        if idx >= len(self._tasks_data):
            return
        t = self._tasks_data[idx]
        ds, cid, tid = t["dataset_id"], t["chart_id"], t["task_id"]

        def on_choice(choice: str | None) -> None:
            if choice is None or choice == "cancel":
                return
            if choice == "clear_vlm":
                n = self.rm.clear_task_evaluations(ds, cid, tid, clear_vlm=True)
                self.notify(f"Cleared VLM evals from {n} entries: {cid}/{tid}", severity="warning")
                return
            if choice == "clear_manual":
                n = self.rm.clear_task_evaluations(ds, cid, tid, clear_manual=True)
                self.notify(f"Cleared manual evals from {n} entries: {cid}/{tid}", severity="warning")
                return
            task_data = self.rm._load_task_results_file(ds, cid, tid)
            count = len(task_data.get("task_results", []))
            for i in range(count - 1, -1, -1):
                self.rm.delete_task_result_entry(ds, cid, tid, i)
            self._tasks_data.pop(idx)
            self._render_tasks(self.query_one("#tasks-search", Input).value)
            self.notify(f"Deleted {count} entries for {cid}/{tid}", severity="warning")

        self.push_screen(DeleteTaskDialog(cid, tid), on_choice)

    def _delete_error(self) -> None:
        table = self.query_one("#errors-table", DataTable)
        if table.row_count == 0:
            return
        row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
        if row_key.value is None:
            return
        idx = int(row_key.value)
        if idx >= len(self._errors_data):
            return
        err = self._errors_data[idx]

        def on_confirm(confirmed: bool | None) -> None:
            if confirmed:
                self.rm.remove_error_result(
                    err["dataset_id"], err["chart_id"], err["task_id"], err["index"]
                )
                self._errors_data = self.rm.find_error_results()
                self._render_errors(self.query_one("#errors-search", Input).value)
                self.notify("Error entry deleted", severity="warning")

        self.push_screen(
            ConfirmDialog(
                "Delete error?",
                f"Delete error entry for {err['chart_id']}/{err['task_id']} ({err['model_name']})?",
            ),
            on_confirm,
        )

    def _batch_delete_errors(self) -> None:
        if not self._errors_data:
            return

        count = len(self._errors_data)

        def on_confirm(confirmed: bool | None) -> None:
            if confirmed:
                deleted = 0
                processed: set[tuple[str, str, str, int]] = set()
                for err in sorted(self._errors_data, key=lambda e: -e["index"]):
                    key = (err["dataset_id"], err["chart_id"], err["task_id"], err["index"])
                    if key in processed:
                        continue
                    processed.add(key)
                    if self.rm.remove_error_result(
                        err["dataset_id"], err["chart_id"], err["task_id"], err["index"]
                    ):
                        deleted += 1
                self._errors_data = self.rm.find_error_results()
                self._render_errors(self.query_one("#errors-search", Input).value)
                self.notify(f"Deleted {deleted} error entries", severity="warning")

        self.push_screen(
            ConfirmDialog(
                "Batch delete ALL errors?",
                f"Delete all {count} error entries from the results?",
            ),
            on_confirm,
        )

    def _delete_manual_eval(self) -> None:
        table = self.query_one("#manual-table", DataTable)
        if table.row_count == 0:
            return
        row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
        if row_key.value is None:
            return
        idx = int(row_key.value)
        if idx >= len(self._manual_data):
            return
        m = self._manual_data[idx]

        def on_confirm(confirmed: bool | None) -> None:
            if confirmed:
                self.rm.delete_manual_evaluation(
                    m["dataset_id"], m["chart_id"], m["task_id"],
                    m["model_info"], m["benchmark_config"], m["participant_id"],
                )
                self._manual_data.pop(idx)
                self._render_manual(self.query_one("#manual-search", Input).value)
                self.notify(
                    f"Deleted manual eval by {m['participant_id']} for {m['chart_id']}/{m['task_id']}",
                    severity="warning",
                )

        self.push_screen(
            ConfirmDialog(
                "Delete manual eval?",
                f"Delete evaluation by '{m['participant_id']}' for {m['chart_id']}/{m['task_id']} ({m['model_name']})?",
            ),
            on_confirm,
        )

    def _delete_vlm_eval(self) -> None:
        table = self.query_one("#vlm-table", DataTable)
        if table.row_count == 0:
            return
        row_key, _ = table.coordinate_to_cell_key(table.cursor_coordinate)
        if row_key.value is None:
            return
        idx = int(row_key.value)
        if idx >= len(self._vlm_data):
            return
        v = self._vlm_data[idx]

        def on_confirm(confirmed: bool | None) -> None:
            if confirmed:
                self.rm.remove_vlm_evaluation(
                    v["dataset_id"], v["chart_id"], v["task_id"],
                    v["entry_index"], v["vlm_index"],
                )
                self._vlm_data.pop(idx)
                self._render_vlm(self.query_one("#vlm-search", Input).value)
                self.notify(
                    f"Deleted VLM eval by {v['judge_name']} for {v['chart_id']}/{v['task_id']}",
                    severity="warning",
                )

        self.push_screen(
            ConfirmDialog(
                "Delete VLM eval?",
                f"Delete VLM evaluation by {v['judge_name']} for {v['chart_id']}/{v['task_id']} ({v['model_name']})?",
            ),
            on_confirm,
        )


def main() -> None:
    app = ResultsBrowserApp()
    app.run()


if __name__ == "__main__":
    main()
