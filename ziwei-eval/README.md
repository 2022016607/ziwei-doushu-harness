# ziwei-eval · 领域 Agent 评测工程

把 `ziwei-agent`（紫微斗数 Agent）从「prompt demo」升级为**可度量、可回归**的评测系统。
一周冲刺计划见 [`WEEK_PLAN.md`](WEEK_PLAN.md)。

## 目录

```
ziwei-eval/
├── WEEK_PLAN.md          # 7 天日程 + 验收 + 面试话术
├── data/
│   ├── cases.jsonl       # 20 条用例（P0-P2）
│   ├── human_scores.csv  # Day1：你人工打分填这里
│   ├── judge_scores.csv  # Day4：judge 输出
│   └── refs/             # 参考盘（可选，judge 用）
├── src/
│   ├── tools.py          # 包 ziwei.js，留存原始输出 + 星曜全集
│   ├── runner.py         # 统一模型接口（OpenAI 兼容，零依赖）
│   ├── metrics.py        # κ / Wilson CI / bootstrap（Day1 就能跑）
│   ├── graders/rule.py   # 三条确定性断言
│   ├── graders/judge.py  # rubric 4 维 judge
│   └── report.py         # 聚合出模型对比表
├── tests/test_p0.py      # P0 回归门禁
├── runs/<model>/         # 模型原始输出 + meta.jsonl
└── reports/              # 版本化报告
```

## 三条命令先跑通

```bash
cd ziwei-eval
python src/metrics.py --demo        # 看 κ / 置信区间怎么算
python tests/test_p0.py             # P0 断言（6 项，全绿说明工具链通）
python src/tools.py --solar 1990-5-15 --time 14:30 --gender 男
```

> 全部纯标准库，**不需要 pip install**。想用 pytest 再 `pip install pytest`。
> 若 pip 被墙：`pip install pytest -i https://pypi.tuna.tsinghua.edu.cn/simple`

## 接模型（Day 3）

```bash
export LLM_BASE_URL="https://api.deepseek.com/v1"
export LLM_API_KEY="sk-xxx"
export LLM_MODEL="deepseek-chat"
python src/runner.py --limit 20
```

换一家再跑一遍（改上面三个变量），就有两个 `runs/<model>/` 可对比。

## 出报告（Day 5）

```bash
python src/report.py --runs runs --out reports/v1.md --price 2.0
```

## 三条铁律

1. **零依赖优先**：评测脚本越少依赖越能复现，面试官 clone 下来就能跑。
2. **测不出数的不算做完**：任何改动都要落到一个数字上。
3. **测试不会红等于没测**：故意塞幻觉，`pytest` 必须变红。
