# 紫微斗数 Agent + 评测 Harness

一套「**确定性排盘（iztro）+ LLM 解读 + 可回归评测**」的紫微斗数 Agent 工程。
附带 Claude 拆解 skill（`bazi-skill`）与排盘脚本（`ziwei-master`，已 vendor iztro，**开箱即用，无需 npm install**）。

## 仓库结构

```
ziwei-doushu-harness/
├── ziwei-agent/          # 系统提示词 AGENT_PROMPT.md + 20 条评测用例 eval_cases.jsonl + EVAL_GUIDE
├── ziwei-eval/           # 评测工程：κ / Wilson 置信区间 / bootstrap、rule 与 judge grader、P0 回归门禁、报告
└── skills/
    ├── bazi-skill/       # Claude 拆解 skill：八字 / 紫微多流派大师工作流（SKILL.md + references + scripts + tests）
    └── ziwei-master/     # 排盘引擎脚本（iztro 已 vendor 在 node_modules，开箱即用）
```

## 三条命令跑通（仓库根目录）

环境要求：**Python 3.10+**（ziwei-eval 纯标准库，可选装 pytest）、**Node ≥ 18**。

```bash
# 1. 确定性排盘（不依赖 LLM，与主流排盘软件可逐项核对）
node skills/ziwei-master/scripts/ziwei.js chart --solar 1990-5-15 --time 14:30 --gender 男 --json

# 2. P0 回归门禁（纯标准库，7 项全绿 = 工具链通）
cd ziwei-eval
python -m tests.test_p0

# 3. 指标演示（κ / Wilson 置信区间 / bootstrap）
python src/metrics.py --demo
```

## 接模型出评测报告

```bash
export LLM_BASE_URL="https://api.deepseek.com/v1"
export LLM_API_KEY="sk-xxx"
export LLM_MODEL="deepseek-chat"
cd ziwei-eval
python src/runner.py --limit 20
python src/report.py --runs runs --out reports/v1.md --price 2.0
```

换一家模型再跑一遍，就有两组 `runs/<model>/` 可对比。

## 用 Agent

把 [`ziwei-agent/AGENT_PROMPT.md`](ziwei-agent/AGENT_PROMPT.md) 全文作为 system prompt 注入任意 Agent/模型即可；工具层自动调用仓库内的 `skills/ziwei-master/scripts/ziwei.js`。

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) 在每次 push / PR 跑 **P0 门禁 + 指标演示 + 排盘冒烟测试**。

## 优化方向

见 [OPTIMIZATION.md](OPTIMIZATION.md)——整理了 inspect_ai、promptfoo、deepeval、lm-evaluation-harness、iztro 等高星开源参考与可落地建议。

## 许可

- 排盘依赖 [iztro](https://github.com/SylarLong/iztro)（MIT License）。
- Agent 提示词、评测用例与评测脚本为原创，仅供学习研究。紫微解读为传统文化视角参考，不构成医疗 / 法律 / 财务建议。
