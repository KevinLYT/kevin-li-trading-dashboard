# Kevin Li 交易辅助网站

**Kevin Li Trading Dashboard** — 中英双语的个人市场研究工具，用于比较 Bitget 可交易的加密现货和美股代币，并研究 BTC 日线信号及宏观事件。

## 功能 / Features

- 默认打开交易工作台。Bitget 现货 BTC、ETH、SOL、XRP、DOGE 对 USDT，支持 1H、4H 和 UTC 日线，叠加成交量、EMA、Range Filter、唐奇安通道与 RSI 14。
- 选择通道过滤 + RSI、放量突破或均线回踩，逐条检查已收盘条件。点图上箭头或历史记录，查看当时的指标、模拟退出点和扣费结果。仓位计划可试算资金、风险、入场、止损、目标与费率，不会下单。
- 独立 BTC 抄底页采用 Coinbase BTC/USD 日线。EMA21 / 55 / 100 / 200、AHR999 与 RSI14 共八项条件需同时满足，其中 RSI14 须连续三个已收盘日处于 50–65。历史信号可复盘收益及回撤。可选通道叠加层不改变阶段判断。
- 宏观日历、Polymarket 概率、恐惧与贪婪指数。
- Binance / Coinbase 现货小时 K 线、成交量柱和盘口，叠加同一场所合约数据推算的横向清算热区。可切换 24 / 48 / 72 小时，斜线表示缺少热区数据。
- 资产筛选、研究评分、7 / 30 / 90 日相对强弱比较、新闻及浏览器本地自选。
- English / 中文切换。使用 `?lang=en#overview` 或 `?lang=zh#overview` 打开交易工作台。`#bottom` 直达 BTC 日线，`#markets` 进入资产筛选。

## 本地运行 / Local development

需要 Node.js 22 或更新版本和 npm。构建时从本地安装的 [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) 打包图表库及许可证。

```sh
npm ci
npm test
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

## 通道与复盘 / Signal replay

工作台的通道算法参考 [Range Filter 公开思路](https://www.tradingview.com/script/lut7sBgG-Range-Filter-DW/)，由本站独立实现。用 EMA(N) 和 EMA(2N−1) 两次平滑相邻收盘价变化的绝对值，再乘宽度倍数。中轨在收盘超出过滤宽度时移动。当前 K 线使用上次收盘确定的轨道。默认 N = 20、宽度 2.5 倍，RSI 14 的阈值为 30 / 70。

蓝点要求同一根触下轨且收盘 RSI ≤ 30。随后五根内收盘回到通道内、高于前收且 30 < RSI < 50，记为修复。同向五根内去重。红点为触上轨且超买，反向修复仅提示风险。阈值可以调整。箭头和模拟为本站规则，和任何 TradingView 脚本的信号都可能有差异。

Each series contains up to 480 Bitget spot candles. The first 199 warm up the study. Signals require closed candles. Simulated long positions enter at the next open with a 2R price target, a ten-bar holding limit and 0.1% fees per side. Positions do not overlap. Ambiguous candles take the stop first, gap-down stops use the open and incomplete results are excluded. No additional slippage is modeled. Manual sizing is separate. Results are descriptive, with no out-of-sample validation.

使用 `node trade-snapshot.mjs` 更新工作台的离线快照。站点每分钟尝试刷新所选标的的三个周期。Worker 验证 Bitget 现货产品状态、OHLCV 合法性和 K 线连续性。接口不可用时检查页面时间及快照提示。

## 数据口径 / Interpretation

研究评分用于安排研究优先级，不是上涨概率。BTC 阶段信号为本站规则，尚未经过独立样本外验证；低估值及严格信号出现后仍可能下跌。清算热图是基于公开数据的压力情景估算，不是真实账户的清算分布。美股区展示交易所提供的代币化产品。

The research score prioritizes further analysis; it is not a probability of profit. BTC signals use site-defined rules without independent out-of-sample validation. Modeled liquidation zones are stress scenarios, not observed account-level liquidations. The stock universe contains exchange-listed tokenized products.

数据源无法访问时会保留注明时间的快照。新闻、宏观时间表和人工研究摘录的覆盖有限；使用时检查页面上的来源与更新时间。

自选和语言偏好保存在访问者的浏览器中。仓库不需要交易账户密钥；不要提交 `.env`、凭据或私人持仓数据。
