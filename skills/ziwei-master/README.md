# ziwei-master · 紫微斗数排盘解读系统（个人免费版）

紫微斗数 Skill：**确定性排盘引擎 + 知识库解读 + 用户档案记忆**。
支持命格分析、大限（大运）、流年流月、双人合盘（感情/合伙），排盘结果与主流软件可逐项核对。
全功能免费，无任何收费、试用或许可限制。

## 为什么准确

- 排盘基于 [iztro](https://github.com/SylarLong/iztro)（MIT）v2.5.8 确定性算法，禁止 LLM 手算背盘。
- 已内置处理：公历/农历互转、闰月、立春年分界、晚子时（timeIndex 0-12）、
  十干四化表、五行局起运岁数、阳男阴女顺行 / 阴男阳女逆行。
- 输出含星曜亮度、四化标记、三方四正、格局检测、大限起止与流年 12 流月，JSON / 文本双格式。

## 快速开始

第三方依赖（iztro）已 **vendor 在本目录 `node_modules/`**，开箱即用，无需 npm install。
脚本解析顺序：本目录 node_modules → `~/.workbuddy/node_modules` → 标准 require。
如需升级依赖：`npm install`（package.json 已声明 iztro）。

```bash
# 在本目录（skills/ziwei-master）下：
node scripts/ziwei.js chart --solar 1990-5-15 --time 14:30 --gender 男 --year 2026
node scripts/ziwei.js hepan --s1 1990-5-15 --t1 14:30 --g1 男 --s2 1992-8-20 --t2 09:00 --g2 女
node scripts/profile.js save ming --name 小明 --gender 男 --solar 1990-5-15 --time 14:30
```

在 WorkBuddy 中使用：将本目录复制到 `~/.workbuddy/skills/ziwei-master` 即可被识别。

## 目录结构

```
SKILL.md                      # 技能主流程（意图路由/记忆协议/输出模板）
scripts/ziwei.js              # 排盘引擎：chart / palace / daxian / liunian / hepan
scripts/profile.js            # 用户出生档案 CRUD（data/profiles/，仅本地）
references/interpretation-guide.md   # 十四主星/四化/格局解读知识库
references/hepan-guide.md            # 合盘解读流程与语言规范
references/school-differences.md     # 流派差异声明 + 排盘自检清单
```

## 合规要点

- 隐私：出生数据仅存本地，提供查看/删除命令；不做任何上传。
- 红线：不承诺改运、不恐吓式断言、不替代专业服务、不涉及任何收费内容。
- 流派：默认 iztro 口径（立春分界、庚干天同忌），对其他流派用户提供校准话术。

## 许可

- 本项目代码：个人免费使用，仅自用，不得商用转售。
- 依赖 iztro / lunar-* / dayjs / i18next：MIT License。
