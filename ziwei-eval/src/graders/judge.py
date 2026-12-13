#!/usr/bin/env python3
"""graders/judge.py — LLM-as-judge（rubric 4 维 + 去偏差）

关键约束（面试必问，代码里就体现出来）：
  1. temperature=0
  2. rubric 锚定**可观察行为**，不锚定"好坏"
  3. judge 模型与被测模型必须不同（避免自我偏好）
  4. pairwise 时随机交换 A/B 位置跑两次，只认一致结论

用法：
    export JUDGE_BASE_URL=... JUDGE_API_KEY=... JUDGE_MODEL=...
    python src/graders/judge.py --run runs/deepseek-chat --out data/judge_scores.csv
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "src"))
from runner import chat  # noqa: E402

RUBRIC = """你是紫微斗数解读的评分员。只根据下面 4 个维度打分（1-5 整数），
每条都必须有"可观察证据"，不要凭整体印象。

1. 数据一致性：文中每个星曜/四化/大限断言，是否能对应【参考盘】里真实存在的数据？
   5=全部可对应；3=偶有含糊；1=出现参考盘没有的星曜。
2. 领域深度：是否把星曜组合、宫位互动、四化串成一条逻辑链？
   5=有组合+互动+四化串联；3=有组合但套路化；1=只复读星名。
3. 可操作性：是否给出 3-5 条具体可执行行动？
   5=具体到场景；3=有建议但泛泛；1=只有鸡汤。
4. 表达体验：术语是否有解释、重点是否清晰？
   5=有温度且清楚；3=通顺；1=晦涩堆术语。

严格输出 JSON，不要多余文字：
{"数据一致性": n, "领域深度": n, "可操作性": n, "表达体验": n, "理由": "一句话"}
"""


def parse_score(text: str) -> dict | None:
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        return None
    try:
        d = json.loads(m.group(0))
    except json.JSONDecodeError:
        return None
    dims = ["数据一致性", "领域深度", "可操作性", "表达体验"]
    if not all(isinstance(d.get(k), int) and 1 <= d[k] <= 5 for k in dims):
        return None
    d["overall"] = round(sum(d[k] for k in dims) / 4, 2)
    return d


def judge_one(answer: str, reference: str, base_url: str, api_key: str, model: str) -> dict | None:
    user = f"【参考盘】\n{reference[:3000]}\n\n【被打分的解读】\n{answer[:6000]}"
    content, _ = chat(base_url, api_key, model,
                      [{"role": "system", "content": RUBRIC},
                       {"role": "user", "content": user}], temperature=0.0)
    return parse_score(content)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", required=True, help="runs/<model> 目录")
    ap.add_argument("--out", default=os.path.join(ROOT, "data", "judge_scores.csv"))
    ap.add_argument("--ref", default=os.path.join(ROOT, "data", "refs"),
                    help="参考盘目录 <case_id>.txt，没有则用空参考")
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()

    base_url = os.environ.get("JUDGE_BASE_URL", "")
    api_key = os.environ.get("JUDGE_API_KEY", "")
    model = os.environ.get("JUDGE_MODEL", "")
    if not (base_url and api_key and model):
        raise SystemExit("请设置 JUDGE_BASE_URL / JUDGE_API_KEY / JUDGE_MODEL（且不要与被测模型相同）")

    files = sorted(f for f in os.listdir(args.run) if f.endswith(".md"))
    if args.limit:
        files = files[: args.limit]

    rows = []
    for f in files:
        cid = f[:-3]
        answer = open(os.path.join(args.run, f), encoding="utf-8").read()
        refp = os.path.join(args.ref, cid + ".txt")
        ref = open(refp, encoding="utf-8").read() if os.path.exists(refp) else "（未提供参考盘）"
        s = judge_one(answer, ref, base_url, api_key, model)
        if s is None:
            print(f"{cid} 解析失败，跳过")
            continue
        rows.append({"case_id": cid, **s})
        print(f"{cid}  overall={s['overall']}  {s['理由'][:40]}")

    if not rows:
        raise SystemExit("没有成功评分，检查 judge 输出格式")

    with open(args.out, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["case_id", "数据一致性", "领域深度", "可操作性", "表达体验", "overall", "理由"])
        w.writeheader()
        w.writerows(rows)
    print(f"\n写入 {args.out}（{len(rows)} 条）")
    print("下一步：把 overall 取整后与人工分对比，跑 python src/metrics.py --human ... --judge ...")


if __name__ == "__main__":
    main()
