# 紫微斗数 Agent · 使用说明

一套「确定性排盘 + LLM 解读 + 评测体系」的紫微斗数 Agent，设计标准对齐 AI 评测/数据工程岗位要求（确定性工具优先、结构化输出、bad case 归因、CI 回归）。

## 文件结构

| 文件 | 作用 |
|------|------|
| `AGENT_PROMPT.md` | **核心交付物**。完整系统提示词：角色/铁律/工具层/工作流/自检/输出模板/few-shot/自评协议。可直接粘入任意 LLM 系统提示词，或作为专家包的 system prompt |
| `EVAL_GUIDE.md` | 评测方案：7 维指标、rubric、bad case 归因模板、回归清单、版本迭代约定 |
| `eval_cases.jsonl` | 20 条评测用例（8 类意图 × 边界场景），P0/P1/P2 分级，只增不删 |
| `examples/ex_chart.txt` | 真实脚本输出样例（完整命盘+流年，1990-5-15 14:30 男） |
| `examples/ex_hepan.txt` | 真实合盘输出样例 |

## 快速开始

1. 把 `AGENT_PROMPT.md` 全文作为 system prompt 注入任意 Agent/模型。
2. 工具链已就绪（仓库内 `skills/ziwei-master` + 已 vendor 的 iztro），在仓库根目录即可调用：
   ```bash
   node skills/ziwei-master/scripts/ziwei.js chart --solar 1990-5-15 --time 14:30 --gender 男 --year 2026
   ```
3. 跑评测：按 `EVAL_GUIDE.md` §3 流程执行 `eval_cases.jsonl`。

## 设计原则（与三份 JD 的对应）

- **确定性数据与生成解耦**（数据开发岗）：排盘 100% 走脚本，LLM 只做解读，杜绝"背盘"幻觉。
- **上下文工程**（Prompt 设计岗）：知识库按意图精准注入（§4 加载表），不整包塞上下文。
- **评测先行**（评测岗）：每个输出有固定模板可校验；每个 bad case 必归因、必转回归用例；P0 指标（排盘准确率、合规）0 容忍。
