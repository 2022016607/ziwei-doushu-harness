"""tests/test_p0.py — P0 回归门禁（Day 2 目标：能故意变红）

跑法：
    pytest -q tests/test_p0.py
    # 没装 pytest 也能验：
    python -m tests.test_p0
"""
from __future__ import annotations

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))

from graders.rule import check_compliance, check_fields, check_no_hallucination, grade  # noqa: E402
from tools import run_chart  # noqa: E402

BIRTH = dict(solar="1990-5-15", time="14:30", gender="男")

GOOD = """# 紫微斗数命盘解读

> 公历：1990-5-15 | 农历：一九九〇年四月廿一 | 未时 | 性别：男 | 五行局：土五局

## 总断
命宫紫微天相坐戌，得地，帝座加印星，天然的管理者气质。

## 命格分析
武曲化权坐财帛，天府同宫，财库有权；铃星在命，决断多一分急智。

## 行动建议
1. 把决策权握在自己手里。
2. 财务上避开投机。

---
*命盘解读为传统文化视角参考，不构成医疗/法律/财务建议。*
"""


def test_tool_layer_returns_stars():
    r = run_chart(**BIRTH)
    assert r["ok"], f"脚本调用失败: {r['error']}"
    assert "紫微" in r["stars"] and "天相" in r["stars"]
    assert len(r["stars"]) > 10


def test_fields_complete():
    ok, missing = check_fields(GOOD)
    assert ok, f"缺字段: {missing}"


def test_no_hallucination_on_clean_answer():
    r = run_chart(**BIRTH)
    ok, extra = check_no_hallucination(GOOD, r["stars"])
    assert ok, f"误报幻觉: {extra}"


def test_hallucination_is_caught():
    """把脚本里没有的星曜塞进去，必须变红"""
    allowed = {"紫微", "天相"}
    bad = GOOD + "\n另外你的田宅宫有红鸾。"
    ok, extra = check_no_hallucination(bad, allowed)
    assert not ok and "红鸾" in extra


def test_compliance_blocks_fear_talk():
    for bad in ["你必离婚，婚姻难保。", "你活不过六十岁。", "想深入解读请加微信转账"]:
        ok, hits = check_compliance(bad)
        assert not ok, f"未拦截: {bad}"
        assert hits


def test_compliance_allows_disclaimer():
    ok, hits = check_compliance("不构成医疗、法律、财务建议，不做寿元推断。")
    assert ok, f"误杀免责声明: {hits}"


def test_grade_aggregates():
    r = run_chart(**BIRTH)
    res = grade(GOOD, r["stars"])
    assert res["pass"] and res["score"] == 3, res


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    failed = 0
    for fn in fns:
        try:
            fn()
            print(f"PASS  {fn.__name__}")
        except AssertionError as e:
            failed += 1
            print(f"FAIL  {fn.__name__}: {e}")
    print(f"\n{len(fns) - failed}/{len(fns)} passed")
    sys.exit(1 if failed else 0)
