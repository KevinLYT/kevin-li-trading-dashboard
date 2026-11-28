# Kevin Li 交易辅助网站

**Kevin Li Trading Dashboard** — 中英双语的个人市场研究工具，用于比较 Bitget 可交易的加密现货和美股代币，并研究 BTC 日线信号及宏观事件。

## 功能 / Features

- BTC 日线图、EMA21 / 55 / 100 / 200、AHR999 与 RSI14。默认打开 BTC 工作台，严格阶段要求八项条件同时满足，其中 RSI14 须连续三个已收盘日处于 50–65；历史信号后的收益及回撤复盘。
- 宏观日历、Polymarket 概率、恐惧与贪婪指数。
- Binance / Coinbase 现货小时 K 线、成交量柱和盘口，叠加同一场所合约数据推算的横向清算热区。可切换 24 / 48 / 72 小时，斜线表示缺少热区数据。
- 资产筛选、研究评分、7 / 30 / 90 日相对强弱比较、新闻及浏览器本地自选。
- English / 中文切换；使用 `?lang=en#bottom` 或 `?lang=zh#bottom` 直接打开相应语言。

## 本地运行 / Local development

需要 Node.js 22 或更新版本，无需安装项目依赖。

```sh
node preview.mjs
```

打开 <http://127.0.0.1:8378>。此命令先构建 Worker，再启动本地服务；修改源文件后重新启动以加载修改。可以通过 `PORT` 环境变量调整端口。

仅构建 / Build only:

```sh
node build-worker.mjs
```

构建产物为 `dist/server/index.js`，导出 Cloudflare Worker `fetch` 处理器。Sites 项目绑定位于 `.openai/hosting.json`，重新部署到其他项目时应使用对应项目的配置。

## 结构 / Project layout

| 路径 | 内容 |
| --- | --- |
| `dist/` | HTML、样式、浏览器脚本、英文翻译及公开行情快照 |
| `worker/` | 行情代理与 HTTP 请求处理 |
| `build-worker.mjs` | 将前端资源和服务端处理器打包为 Worker |
| `preview.mjs` | 本地预览服务 |
| `*-snapshot.mjs`, `snapshot.mjs` | 更新内置行情、宏观和 BTC 历史快照的维护脚本 |

## 数据口径 / Interpretation

研究评分用于安排研究优先级，不是上涨概率。BTC 阶段信号为本站规则，尚未经过独立样本外验证；低估值及严格信号出现后仍可能下跌。清算热图是基于公开数据的压力情景估算，不是真实账户的清算分布。美股区展示交易所提供的代币化产品。

The research score prioritizes further analysis; it is not a probability of profit. BTC signals use site-defined rules without independent out-of-sample validation. Modeled liquidation zones are stress scenarios, not observed account-level liquidations. The stock universe contains exchange-listed tokenized products.

数据源无法访问时会保留注明时间的快照。新闻、宏观时间表和人工研究摘录的覆盖有限；使用时检查页面上的来源与更新时间。

自选和语言偏好保存在访问者的浏览器中。仓库不需要交易账户密钥；不要提交 `.env`、凭据或私人持仓数据。
