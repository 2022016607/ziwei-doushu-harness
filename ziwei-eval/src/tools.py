#!/usr/bin/env python3
"""tools.py — 把 ziwei.js 包成可记录的工具层（评测可回溯的前提）

设计要点：
  1. 每次调用都保留**原始输出**，判分时只认这份原始输出里的星曜
  2. 结构化解析出「星曜全集」，供 rule grader 做零幻觉检查
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

# node 优先从 PATH 解析；找不到再回退到 WorkBuddy 托管版本（开发机）
NODE = shutil.which("node") or r"C:/Users/LENOVO/.workbuddy/binaries/node/versions/22.22.2-3/node.exe"
# ziwei.js 默认为本仓库相对路径：<repo>/skills/ziwei-master/scripts/ziwei.js
# 可用环境变量 ZIWEI_SCRIPT 覆盖
_ZIWEI_DEFAULT = str(
    (Path(__file__).resolve().parents[2] / "skills" / "ziwei-master" / "scripts" / "ziwei.js")
)
ZIWEI = os.environ.get("ZIWEI_SCRIPT", _ZIWEI_DEFAULT)

# 紫微斗数全部星曜名（用于从脚本输出中抽取"允许出现的集合"）
ALL_STARS = [
    "紫微", "天机", "太阳", "武曲", "天同", "廉贞", "天府", "太阴", "贪狼", "巨门",
    "天相", "天梁", "七杀", "破军",
    "左辅", "右弼", "文昌", "文曲", "天魁", "天钺", "禄存", "天马",
    "擎羊", "陀罗", "火星", "铃星", "地空", "地劫",
    "红鸾", "天喜", "天姚", "天厨", "天月", "蜚廉", "天刑", "天官", "天福",
    "三台", "八座", "恩光", "天贵", "台辅", "封诰", "天空", "孤辰", "寡宿",
]


def run_chart(solar: str | None = None, lunar: str | None = None, time: str = "不详",
              gender: str = "男", year: int | None = None, leapmonth: bool = False,
              timeout: int = 60) -> dict:
    """调 ziwei.js chart，返回 {ok, raw, stars, error, cmd}"""
    cmd = [NODE, ZIWEI, "chart"]
    if lunar:
        cmd += ["--lunar", lunar]
        if leapmonth:
            cmd.append("--leapmonth")
    elif solar:
        cmd += ["--solar", solar]
    else:
        raise ValueError("solar 或 lunar 必须给一个")
    cmd += ["--time", str(time), "--gender", gender]
    if year:
        cmd += ["--year", str(year)]

    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, encoding="utf-8")
    except subprocess.TimeoutExpired:
        return {"ok": False, "raw": "", "stars": set(), "error": "timeout", "cmd": cmd}

    raw = (p.stdout or "") + (p.stderr or "")
    if p.returncode != 0:
        return {"ok": False, "raw": raw, "stars": set(), "error": (p.stderr or "").strip(), "cmd": cmd}

    return {"ok": True, "raw": raw, "stars": extract_stars(raw), "error": "", "cmd": cmd}


def extract_stars(raw_text: str) -> set[str]:
    """从脚本原始输出里抽出实际出现的星曜集合"""
    return {s for s in ALL_STARS if s in raw_text}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--solar")
    ap.add_argument("--lunar")
    ap.add_argument("--time", default="不详")
    ap.add_argument("--gender", default="男")
    ap.add_argument("--year", type=int)
    ap.add_argument("--leapmonth", action="store_true")
    args = ap.parse_args()

    r = run_chart(args.solar, args.lunar, args.time, args.gender, args.year, args.leapmonth)
    print(r["raw"])
    print("-" * 46)
    print("ok:", r["ok"], "| 星曜数:", len(r["stars"]))
    print("星曜集合:", "、".join(sorted(r["stars"])))
    if not r["ok"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
