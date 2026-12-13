<div align="center">

<img src="docs/images/banner.png" alt="ziwei-master · 紫微斗数确定性排盘 × AI 解读" width="880">

# ziwei-master

**确定性排盘 × AI 解读的紫微斗数 Skill**

[![引擎](https://img.shields.io/badge/引擎-iztro%20v2.5.8%20确定性算法-8250df)](https://github.com/SylarLong/iztro)
[![验证](https://img.shields.io/badge/排盘-逐项可核对-1a7f37)](#-准确性从哪来)
[![输入](https://img.shields.io/badge/输入-公历%20·%20农历%20·%20闰月%20·%20晚子时-0969da)]()
[![输出](https://img.shields.io/badge/输出-JSON%20·%20文本-cf222e)]()
[![隐私](https://img.shields.io/badge/数据-仅存本地-d4a72c)]()

命格分析 · 大限（十年大运）· 流年流月 · 双人合盘 · 本地记忆档案

</div>

---

## 这是什么

一个紫微斗数 Skill，把**排盘**和**解读**拆给各自最擅长的角色：

- **排盘** → [iztro](https://github.com/SylarLong/iztro) 确定性算法引擎，同一输入永远同一结果，可和主流排盘软件逐项核对；
- **解读** → LLM 依据内置知识库（十四主星 / 四化 / 格局 / 合盘四步法）生成，被铁律约束：**一颗星都不许它自己编**。

## 六大能力

<img src="docs/images/features.png" alt="六大能力" width="880">

| 能力 | 命令 | 说明 |
|------|------|------|
| 完整命盘 | `ziwei.js chart` | 十二宫 + 生年四化 + 格局 + 大限 + 当年流年流月 |
| 单宫深查 | `ziwei.js palace 夫妻` | 本宫星曜亮度/四化 + 三方四正联动 |
| 大限总览 | `ziwei.js daxian` | 起运岁数 = 五行局数，顺逆行自动判定 |
| 流年流月 | `ziwei.js liunian --year 2026` | 流年四化 + 12 流月节奏 |
| 双人合盘 | `ziwei.js hepan` | 感情/合伙通用，契合指标确定性计算 |
| 记忆档案 | `profile.js save/list` | 出生信息存本地，跨对话免重复询问 |

## 效果

### 完整排盘（真实输出）

<img src="docs/images/effect-chart.png" alt="完整排盘真实输出" width="880">

> 一次命令拿到：农历换算、四柱、五行局、命主身主、十二宫（主星亮度 + 辅星 + 四化标记）、生年四化、格局检测、十二步大限。

### 流年 + 12 流月（真实输出）

<img src="docs/images/effect-liunian.png" alt="2026 丙午年流年流月" width="880">

> 流年四化 chips、流曜落宫、流月命宫与月四化逐月列出——节奏点精确到月。

### 双人合盘（真实输出）

<img src="docs/images/effect-hepan.png" alt="双人合盘" width="880">

> 双方命宫型态、夫妻宫桃花星、契合度指标由算法输出；解读遵循「先各自 → 再互动 → 再冲突点 → 再经营建议」，拒绝"绝配/相克"式话术。

## 准确性从哪来

<img src="docs/images/architecture.png" alt="架构：为什么它不会瞎编" width="880">

已内置并验证的算法细节：

- **十干四化表**（甲廉破武阳…）逐干核对通过
- **五行局起运**：水2 / 木3 / 金4 / 土5 / 火6
- **顺逆行规则**：阳男阴女顺行、阴男阳女逆行
- **年干分界**：以立春为界（2026-1-25 出生正确判为乙巳年）
- **边界处理**：闰月、晚子时（timeIndex 0-12）、时辰不详兜底
- **自检清单**：每次解读前核对年干四化、起运岁数、大限方向（见 `references/school-differences.md`）

## 快速开始

```bash
git clone <this-repo> && cd ziwei-master
npm install                      # 安装 iztro

# 完整排盘
node scripts/ziwei.js chart --solar 1990-5-15 --time 14:30 --gender 男 --year 2026

# 农历输入（闰月加 --leapmonth）
node scripts/ziwei.js chart --lunar 1990-4-21 --time 未时 --gender 女

# 双人合盘
node scripts/ziwei.js hepan --s1 1990-5-15 --t1 14:30 --g1 男 --s2 1992-8-20 --t2 09:00 --g2 女

# 保存档案，跨对话免重复询问
node scripts/profile.js save ming --name 小明 --gender 男 --solar 1990-5-15 --time 14:30
```

在 WorkBuddy 中：将本目录复制到 `~/.workbuddy/skills/ziwei-master` 即可被自动触发
（触发词：「紫微斗数」「排盘」「命盘」「大运」「流年」「合盘」「合婚」）。

## 项目结构

```
SKILL.md                            # 技能主流程：意图路由 / 记忆协议 / 输出模板
scripts/ziwei.js                    # 排盘引擎：chart / palace / daxian / liunian / hepan
scripts/profile.js                  # 用户出生档案 CRUD（data/profiles/，仅本地）
references/interpretation-guide.md  # 十四主星 / 四化 / 格局解读知识库
references/hepan-guide.md           # 合盘解读流程与语言规范
references/school-differences.md    # 流派差异声明 + 排盘自检清单
docs/images/                        # 本 README 展示图
```

## 常见问题

<details>
<summary><b>和 xx 排盘软件结果不一样？</b></summary>

紫微斗数存在流派差异（年干分界、闰月处理、四化口径等）。本引擎默认 iztro 口径（立春分界、庚干天同忌），与多数主流软件一致；差异场景的应答话术见 `references/school-differences.md`。
</details>

<details>
<summary><b>时辰记不清怎么办？</b></summary>

支持「两个时辰都排出来对比」；完全不详时用 `--time 不详` 排盘并明确声明局限，绝不假装精确。
</details>

<details>
<summary><b>会拿我的生日数据做什么？</b></summary>

什么都不做。档案仅存本机 `data/profiles/`，不上传任何服务器，`profile.js delete` 一键删除。
</details>

## 定位与边界

紫微斗数为中华传统文化体系，本工具仅供**文化研究与自我探索**参考，不构成任何医疗、法律、财务、心理建议；不承诺改运，不做恐吓式预测，重大决策请咨询专业人士。

<div align="center">
<sub>ziwei-master · 排盘交给算法，解读交给知识库，判断留给你自己</sub>
</div>
