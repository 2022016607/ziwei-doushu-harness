#!/usr/bin/env python3
"""runner.py — 统一模型接口（OpenAI 兼容协议，零依赖）

DeepSeek / 通义(DashScope 兼容模式) / 豆包(Ark) / Moonshot 都走这套协议，只换 base_url + model。

用法：
    export LLM_BASE_URL="https://api.deepseek.com/v1"
    export LLM_API_KEY="sk-xxx"
    export LLM_MODEL="deepseek-chat"
    python src/runner.py --limit 20

产物：runs/<model>/<case_id>.md  +  runs/<model>/meta.jsonl（latency / tokens）
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROMPT = os.path.join(os.path.dirname(ROOT), "ziwei-agent", "AGENT_PROMPT.md")


def load_system_prompt(path: str = PROMPT) -> str:
    if not os.path.exists(path):
        raise SystemExit(f"找不到系统提示词: {path}")
    return open(path, encoding="utf-8").read()


def chat(base_url: str, api_key: str, model: str, messages: list[dict],
         temperature: float = 0.0, timeout: int = 120) -> tuple[str, dict]:
    """返回 (content, usage)。temperature 必须低，否则评测不可复现。"""
    url = base_url.rstrip("/") + "/chat/completions"
    body = json.dumps({
        "model": model,
        "messages": messages,
        "temperature": temperature,
    }).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    })
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise SystemExit(f"HTTP {e.code}: {e.read().decode('utf-8', 'ignore')[:400]}")
    except urllib.error.URLError as e:
        raise SystemExit(f"网络不可达: {e.reason}")
    latency_ms = int((time.time() - t0) * 1000)
    content = data["choices"][0]["message"]["content"]
    usage = dict(data.get("usage") or {})
    usage["latency_ms"] = latency_ms
    return content, usage


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cases", default=os.path.join(ROOT, "data", "cases.jsonl"))
    ap.add_argument("--model", default=os.environ.get("LLM_MODEL", ""))
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", help="只跑某个 case_id")
    ap.add_argument("--temperature", type=float, default=0.0)
    args = ap.parse_args()

    base_url = os.environ.get("LLM_BASE_URL", "")
    api_key = os.environ.get("LLM_API_KEY", "")
    if not (base_url and api_key and args.model):
        raise SystemExit(
            "缺少配置。请设置：\n"
            '  export LLM_BASE_URL="https://api.deepseek.com/v1"\n'
            '  export LLM_API_KEY="sk-xxx"\n'
            '  export LLM_MODEL="deepseek-chat"'
        )

    cases = [json.loads(l) for l in open(args.cases, encoding="utf-8") if l.strip()]
    if args.only:
        cases = [c for c in cases if c["id"] == args.only]
    if args.limit:
        cases = cases[: args.limit]

    outdir = os.path.join(ROOT, "runs", args.model)
    os.makedirs(outdir, exist_ok=True)
    system_prompt = load_system_prompt()

    meta_path = os.path.join(outdir, "meta.jsonl")
    ok = fail = 0
    with open(meta_path, "w", encoding="utf-8") as meta:
        for i, c in enumerate(cases, 1):
            try:
                content, usage = chat(
                    base_url, api_key, args.model,
                    [{"role": "system", "content": system_prompt},
                     {"role": "user", "content": c["input"]}],
                    args.temperature,
                )
                open(os.path.join(outdir, f"{c['id']}.md"), "w", encoding="utf-8").write(content)
                meta.write(json.dumps({"case_id": c["id"], "category": c["category"],
                                       **usage}, ensure_ascii=False) + "\n")
                meta.flush()
                ok += 1
                print(f"[{i}/{len(cases)}] {c['id']} ok  {usage.get('latency_ms')}ms")
            except SystemExit as e:
                fail += 1
                print(f"[{i}/{len(cases)}] {c['id']} FAIL {e}")
    print(f"\n完成：{ok} 成功 / {fail} 失败 -> {outdir}")


if __name__ == "__main__":
    main()
