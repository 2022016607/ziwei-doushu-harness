#!/usr/bin/env python3
"""report.py — 把 runs/ 聚合成一张模型对比表（Day 5）

不需要 API 就能算：字段完整率、合规违规数、延迟 p50/p95、token、成本、输出长度。
排盘准确率 / judge 分 / 一致性 由其它脚本产出后手动填进表头。

用法：
    python src/report.py --runs runs --out reports/v1.md --price 2.0
"""
from __future__ import annotations

import argparse
import json
import os
import statistics
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
from graders.rule import check_compliance, check_fields  # noqa: E402


def pct(vals: list[float], p: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, int(round((p / 100) * (len(s) - 1)))))
    return s[idx]


def analyze(run_dir: str, price: float) -> dict:
    md_files = sorted(f for f in os.listdir(run_dir) if f.endswith(".md"))
    metas = []
    mp = os.path.join(run_dir, "meta.jsonl")
    if os.path.exists(mp):
        metas = [json.loads(l) for l in open(mp, encoding="utf-8") if l.strip()]
    lat = [m.get("latency_ms", 0) for m in metas if m.get("latency_ms")]
    tokens = [m.get("total_tokens", 0) for m in metas if m.get("total_tokens")]

    field_ok = compliance_bad = 0
    lens = []
    for f in md_files:
        text = open(os.path.join(run_dir, f), encoding="utf-8").read()
        lens.append(len(text))
        if check_fields(text)[0]:
            field_ok += 1
        if not check_compliance(text)[0]:
            compliance_bad += 1

    n = max(1, len(md_files))
    return {
        "model": os.path.basename(run_dir.rstrip("/\\")),
        "n": len(md_files),
        "字段完整率": field_ok / n,
        "合规违规": compliance_bad,
        "延迟p50": pct(lat, 50),
        "延迟p95": pct(lat, 95),
        "均token": statistics.mean(tokens) if tokens else 0,
        "成本￥": (sum(tokens) / 1_000_000) * price if tokens else 0.0,
        "均长度": statistics.mean(lens) if lens else 0,
    }


def to_markdown(rows: list[dict], price: float) -> str:
    head = ("| 模型 | 条数 | 字段完整率 | 合规违规 | 延迟 p50 | 延迟 p95 | 均 token | 估算成本 | 均长度 |\n"
            "|---|---|---|---|---|---|---|---|---|\n")
    body = ""
    for r in rows:
        body += (f"| {r['model']} | {r['n']} | {r['字段完整率']:.0%} | {r['合规违规']} | "
                 f"{r['延迟p50']} ms | {r['延迟p95']} ms | {r['均token']:.0f} | "
                 f"￥{r['成本￥']:.3f} | {r['均长度']:.0f} 字 |\n")
    note = (f"\n> 成本按 ￥{price}/1M tokens 粗估，仅用于横向比较。\n"
            "> 待补：排盘准确率（golden diff）、judge rubric 均分、judge 与人工 κ、3 次重跑一致性。\n")
    return head + body + note


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", default=os.path.join(ROOT, "runs"))
    ap.add_argument("--out", default=os.path.join(ROOT, "reports", "v1.md"))
    ap.add_argument("--price", type=float, default=2.0, help="￥/1M tokens")
    args = ap.parse_args()

    run_dirs = [os.path.join(args.runs, d) for d in sorted(os.listdir(args.runs))
                if os.path.isdir(os.path.join(args.runs, d))]
    if not run_dirs:
        raise SystemExit(f"{args.runs} 下没有模型运行目录，先跑 src/runner.py")

    rows = [analyze(d, args.price) for d in run_dirs if any(f.endswith(".md") for f in os.listdir(d))]
    md = "# 模型横向评测报告 v1\n\n" + to_markdown(rows, args.price)
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    open(args.out, "w", encoding="utf-8").write(md)
    print(md)
    print(f"已写入 {args.out}")


if __name__ == "__main__":
    main()
