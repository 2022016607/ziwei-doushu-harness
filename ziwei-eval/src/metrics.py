#!/usr/bin/env python3
"""metrics.py — 一致性 / 置信区间工具（纯标准库，零安装）

Day 1 就能用：
    python src/metrics.py --demo
    python src/metrics.py --human data/human_scores.csv --judge data/judge_scores.csv
"""
from __future__ import annotations

import argparse
import csv
import math
import random
import statistics
from collections import Counter


# ---------- 读取 ----------
def read_scores(path: str, col: str = None) -> dict[str, int]:
    """读 case_id,<score> 的 csv，返回 {case_id: int}"""
    out: dict[str, int] = {}
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames or []
        if col is None:
            cands = [c for c in fields if c != "case_id" and "note" not in c]
            if not cands:
                raise ValueError(f"{path} 里找不到分数字段，实际字段: {fields}")
            col = cands[0]
        for row in reader:
            raw = (row.get(col) or "").strip()
            if not raw:
                continue
            out[row["case_id"].strip()] = int(float(raw))
    return out


# ---------- 一致性 ----------
def cohen_kappa(a: list[int], b: list[int], weighted: bool = True, k: int = 5) -> float:
    """有序评分一致性。weighted=True 用 quadratic weighted kappa（推荐）。

    名义 κ：只有完全同分才算一致（对角线）。
    加权 κ：差 1 分按 (1-1/(k-1)^2) 记部分一致，差 4 分几乎不算一致。
    """
    assert len(a) == len(b) and a, "两组分数长度必须一致且非空"
    n = len(a)
    ca, cb = Counter(a), Counter(b)

    def w(i: int, j: int) -> float:
        if not weighted:
            return 1.0 if i == j else 0.0
        return 1.0 - ((i - j) ** 2) / ((k - 1) ** 2)

    po = sum(w(x, y) for x, y in zip(a, b)) / n
    pe = 0.0
    for i in range(1, k + 1):
        for j in range(1, k + 1):
            pe += w(i, j) * (ca[i] / n) * (cb[j] / n)

    if abs(1.0 - pe) < 1e-12:
        return 1.0
    return (po - pe) / (1.0 - pe)


def exact_agreement(a: list[int], b: list[int]) -> float:
    return sum(1 for x, y in zip(a, b) if x == y) / len(a)


# ---------- 置信区间 ----------
def wilson_ci(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    """比例（通过率/违规率）的 95% 置信区间，小样本比正态近似可靠。"""
    if n == 0:
        return (0.0, 0.0)
    p = k / n
    denom = 1 + z * z / n
    center = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denom
    return (max(0.0, center - half), min(1.0, center + half))


def bootstrap_ci(vals: list[float], stat=statistics.mean, b: int = 2000,
                 alpha: float = 0.05, seed: int = 42) -> tuple[float, float]:
    """均值的 bootstrap 置信区间。样本少、分布歪时用它比 t 区间稳。"""
    if not vals:
        return (0.0, 0.0)
    rng = random.Random(seed)
    n = len(vals)
    stats = []
    for _ in range(b):
        sample = [vals[rng.randrange(n)] for _ in range(n)]
        stats.append(stat(sample))
    stats.sort()
    lo = stats[int((alpha / 2) * b)]
    hi = stats[int((1 - alpha / 2) * b) - 1]
    return (lo, hi)


def min_n_for_proportion(p: float = 0.5, e: float = 0.1, z: float = 1.96) -> int:
    """样本量估算：n ≈ z²p(1-p)/e²"""
    return math.ceil((z * z * p * (1 - p)) / (e * e))


# ---------- 报告 ----------
def diagnose(a: list[int], b: list[int]) -> None:
    diffs = [(abs(x - y), x, y) for x, y in zip(a, b)]
    big = sum(1 for d, _, _ in diffs if d >= 2)
    print(f"  完全一致率      : {exact_agreement(a, b):.3f}")
    print(f"  名义 κ          : {cohen_kappa(a, b, weighted=False):.3f}")
    print(f"  quadratic κ     : {cohen_kappa(a, b, weighted=True):.3f}   <- 主指标")
    print(f"  分歧≥2 分的条数 : {big}/{len(a)}")
    if big:
        print("  建议：先查 rubric 里最含糊的那一档定义，再看 judge prompt")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", action="store_true", help="用合成数据跑通流程")
    ap.add_argument("--human", help="人工评分 csv")
    ap.add_argument("--judge", help="judge 评分 csv")
    ap.add_argument("--n", type=int, default=5, help="分数量程，默认 1-5")
    args = ap.parse_args()

    if args.human and args.judge:
        h, j = read_scores(args.human), read_scores(args.judge)
        common = sorted(set(h) & set(j), key=lambda x: x)
        if not common:
            raise SystemExit("两个 csv 没有共同的 case_id")
        a = [h[c] for c in common]
        b = [j[c] for c in common]
        print(f"对齐 {len(common)} 条用例")
        diagnose(a, b)
        print(f"  人工均分        : {statistics.mean(a):.2f}  "
              f"bootstrap 95%CI [{bootstrap_ci(a)[0]:.2f}, {bootstrap_ci(a)[1]:.2f}]")
        return

    if args.demo:
        rng = random.Random(7)
        # 模拟"两个评分者 78% 一致"的情形
        a = [rng.randint(1, 5) for _ in range(60)]
        b = [x if rng.random() < 0.78 else max(1, min(5, x + rng.choice([-2, -1, 1, 2]))) for x in a]
        print("[demo] 合成数据 60 条，故意制造约 78% 一致")
        diagnose(a, b)
        print()
        k, n = 18, 20
        lo, hi = wilson_ci(k, n)
        print(f"  示例通过率 {k}/{n} = {k/n:.0%}，95%CI [{lo:.1%}, {hi:.1%}]")
        print(f"  -> 样本只有 {n} 条时，结论区间宽达 {(hi-lo)*100:.0f} 个百分点")
        print(f"  误差 e=10% 时建议样本量: {min_n_for_proportion(0.5, 0.1)} 条")
        return

    ap.print_help()


if __name__ == "__main__":
    main()
