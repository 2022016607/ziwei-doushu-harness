# 优化方向 · GitHub 高星参考

整理自 2026-12 检索的高星开源仓库，按"可落地程度"排序。星数为近似值，会随时间变化。

## 1. 用成熟评测框架替换自研 runner（最高优先）

当前 `ziwei-eval` 自写了 `runner.py` / `metrics.py` / `graders/`。可对标下列框架，把"指标计算 + judge + 报告"交给成熟实现，自己只保留领域用例与金标：

- **UKGovernmentBEIS/inspect_ai** ★~3.5k — https://github.com/UKGovernmentBEIS/inspect_ai
  内置 κ / bootstrap / Wilson 置信区间，与本项目 `metrics.py` 几乎一一对应。建议：把 `eval_cases.jsonl` 转成 inspect dataset，用 `Metric` 接口接 rule grader，直接拿到带置信区间的对比表。
- **promptfoo/promptfoo** ★~26k — https://github.com/promptfoo/promptfoo
  CLI 评测 + 红队 + CI。建议：回归 `AGENT_PROMPT.md` 的版本（每次改提示词自动跑 20 条用例），适合放在 GitHub Actions 做提示词 diff 门禁。
- **confident-ai/deepeval** ★~17k — https://github.com/confident-ai/deepeval
  内置 G-Eval / LLM-as-judge 模板。建议：替换 `graders/judge.py`，用其 `GEval` 让 rubric 4 维打分更规范。
- **EleutherAI/lm-evaluation-harness** ★~14.6k — https://github.com/EleutherAI/lm-evaluation-harness
  公开基准对照。建议：跑一遍把紫微任务接成自定义 task，与公开模型横向对比。

## 2. LLM-as-judge 最佳实践

当前 `graders/judge.py` 是单裁判。建议升级（参考 RewardBench2 / mini-claude eval 模板）：

- 先让模型推理再打分（chain-of-thought），`temperature=0`；
- 多裁判且**非同一家族**（如一家出分、一家复核），取中位数；
- 能用二元断言就不用连续分（rule grader 已经在做，继续扩大覆盖）。

## 3. 排盘引擎交叉校验

- **SylarLong/iztro** ★~1.1k — https://github.com/SylarLong/iztro
  本项目底层依赖。建议：锁定版本、写一条金标脚本输出，PR 时自动 diff，防止 iztro 升级导致排盘口径漂移。
- **react-iztro** ★~311 — https://github.com/SylarLong/react-iztro
  建议：前端展示星盘时复用，避免自己画命盘。

## 4. CI / 仓库结构

- 当前 `.github/workflows/ci.yml` 已跑 P0 门禁。下一步可加：
  - `promptfoo` 提示词回归步骤（改 `AGENT_PROMPT.md` 触发）；
  - 金标 JSON 一致性 diff（iztro 升级保护）。
- 参考 **BrianPugh/python-template** 的 pre-commit / coverage / release workflow：
  https://github.com/BrianPugh/python-template
