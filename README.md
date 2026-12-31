# 行程地图

## 2027 年一季度运行图

国铁自 2026 年 12 月 28 日起按新车次号匹配。跨日上车按列车始发日核对 GTFS 日历。12 月 27 日至 31 日的五份快照随 Pages 部署，前后同号列车分别匹配。未按新图更新的旧版 RailLog 不用于补齐调图后的空缺。数据为公开快照，不能保证每一趟列车的实际开行情况。

数据来自 [Chinese Railway GTFS](https://github.com/wensimehrp/chinese-railway-gtfs)（Jeremy Gao，CC BY 4.0），[数据仓库](https://github.com/iicpcw/rail-atlas-data)将停站、开行日期和换号信息整理为压缩索引。部署前执行 `node scripts/stage-timetables.mjs`，随后执行 `node scripts/build.mjs` 和 `node tests/cutover.cjs`。

桌面端默认显示大地图。可切换列表、日历，宽屏支持分栏和全屏地图。点击侧栏顶部按钮收起导航。手机可通过左上角菜单查看生成进度。

本地修正更新：缓存路网匹配失败时扩大站区股道候选范围，并保留真实轨道拓扑与里程校验。车站分片及路网目录持久缓存；最多两个后台线程并行计算，低核心设备使用一个。生成过程合并刷新，减少界面卡顿。页面、底图、未缓存时刻表仍可能需要联网。

页面：https://iicpcw.github.io/rail-atlas/
代码：https://github.com/iicpcw/rail-atlas
公共数据：https://github.com/iicpcw/rail-atlas-data

## 使用

运行 `python launch.py`，或在 Windows 双击 start.cmd。通过本地 HTTP 服务打开，不能直接双击 HTML。

支持 XLS/XLSX 多工作表导入、合并多个年份、勾选生成、日历筛选与手动添加行程。手动填写可选择仅添加或添加并生成。

- 中国国铁：出发日期、车次、精确起终站名必填。
- 日本铁路：出发日期、精确起终站名必填，不要求车次或选择运营方。
- 航空：起终机场三字码、航班号必填，日期可空。跨时区航班建议填写到达日期。

日期从单元格或年度 Sheet 识别；日历覆盖跨日行程。生成按钮作用于全部已导入年份；日历控制展示。生成失败的记录集中置顶。取消勾选隐藏轨迹。

铁路为红色半透明线，航空为 1.5px 黄色半透明线并绘制在铁路下方；机场和车站均为半径 4px 实心圆点。PC 侧栏可收起，支持 GeoJSON 与 1920×1280 PNG 分享图片。分享图片在本机生成。

## 铁路路径

优先读取静态国铁站点坐标，缺失再查询 OpenRailwayMap；当前坐标索引覆盖 5,418 个站名。站名匹配包含 OSM 历史名称、别名和铁路网络信息。

中国铁路按出发日期和车次读取历史停站表，再沿现有 OSM 铁路生成。历史快照不等于当天实际开行记录。旧线路按现有轨道匹配，不用公路或直线冒充铁路。

异常路径会自动尝试正反向寻路、备用铁路后端、跨相邻站匹配、站区多股道连通搜索、静态路网及扩大范围的实时路网查询。结果须通过停站、铁路标签、连接与里程校验后才采用；真实换向保留。公共接口或 OSM 数据仍可能缺失，无法通过校验的记录保留原因以便继续修复。

## 数据与隐私

时刻表大文件在独立数据仓库保存，应用按需读取；已停止全量历史后台下载。未缓存版本通过 RailLog 公开历史接口按需查询，成功结果在浏览器复用。网页部署不再抓取全量时刻表。

已有公开数据包含 82 份批量快照，历史补充 11,579 条记录（2019-06-28 完整快照 9,526 条；2019-08-15 部分记录 2,053 条），不是 2019 至今逐日全量数据库。

来源：RailRhythm12306（https://github.com/wj0575/RailRhythm12306）；Chinese Railway GTFS（Jeremy Gao，CC BY 4.0，https://github.com/wensimehrp/chinese-railway-gtfs）；RailLog（https://github.com/denglihong2007/RailLog）；OpenStreetMap contributors（ODbL，https://www.openstreetmap.org/copyright）。底图 OpenFreeMap，地形 Mapzen DEM。

表格在浏览器读取；外部接口仅收到查询所需站名、坐标、车次及版本。访客计数使用不蒜子，不上传行程表。刷新前请导出需要保留的轨迹。

## 开发

修改后运行 `node scripts/build.mjs`，执行 tests 下的 Node 测试及 `node test-generation.cjs`。GitHub Actions 校验并部署 dist。只发布 index.html 引用的版本化 bundle，不发布本地 QA 页面、用户表格或下载临时文件。

生成性能：最多两条独立行程并行处理；同一取消范围内相同 GET 请求合并；经过校验的本地路网优先于远程寻路。公共接口仍按主机排队和限速，403/429 冷却保持有效。


### 本地铁路寻路试点
江苏、浙江、安徽使用 Geofabrik 2026-11-27 OSM 提取包（来源和 SHA-256 见 scripts/network-sources.json），部署时由 scripts/build-networks.cjs 校验并生成约 3 MB 的压缩铁路数据。浏览器按区域下载、持久缓存，在 Web Worker 联合匹配全程停站；原始 OSM 节点 ID 保留跨省连接，站内侧线保留以支持换向，不按坐标接近程度虚构连接。铁路数据遵循 ODbL，署名 OpenStreetMap contributors。

已验证 G7402、G7408 跨省全程，每条路径边均存在于源 OSM 数据，没有远程寻路请求。计算耗时不含首次数据下载、车站和时刻表查询。覆盖外及未通过里程校验的路径继续使用原有自动修复流程；覆盖范围以文末更新为准。复现：node scripts/build-networks.cjs，然后 node tests/local-networks.cjs。源文件日期固定，更新路网必须更新校验值并重新执行验证。


### 华东、华南扩展
本地国铁/城际路网现包括上海、江苏、浙江、安徽、福建、江西、山东、广东、广西、海南，广东提取包包括港澳地理范围，已验证香港西九龙高铁连接。澳门轻轨不属于本次 `railway=rail` 国铁/城际数据范围，不声称已完成轻轨本地寻路。各包仍按需下载，跨省使用原始 OSM 节点拼接，离开以上范围的行程保留远程补充流程。
新增 tests/expanded-networks.cjs 验证 9 组跨省、岛内、香港及广东城际线路；合计压缩数据约 10 MB，首次仅下载所需区域。固定日期与 SHA-256 校验保持，下载增加 20 秒超时及相同取消范围内的请求合并。

### Release 1.0：华北与日本本州
新增北京、天津、河北、山西、内蒙古，以及本州东北、关东、中部、关西、中国地方五个路网包。日本保留普通铁路、地铁、轻轨、单轨等实际轨道类型；中国国铁寻路仍排除地铁。另缓存 7,944 个 OSM 日本车站节点身份，保留运营方和精确站名，按需读取 16 个车站分片。未收录的车站面或关系对象仍可通过在线站点索引补充。日本多站行程联合选择站点，并优先匹配站点所属运营方的已标注轨道。区域外及无法通过校验的路径仍使用远程补充，不保证所有线路完全脱离外部服务。

生成失败后显示“重试失败行程（数量）”，一次重新生成所有已尝试且失败的行程，不受年份、日期及列表筛选限制。成功轨迹和勾选状态保持不变；重试期间禁用按钮，重试不复用完整或分段轨迹缓存，仍遵守外部接口限流冷却。未尝试生成的导入校验错误不会进入重试队列，缺少必填字段仍需先修正。

Release 附带本地运行包、包含已构建数据的源码包和独立铁路数据包。下载本地运行包解压后使用 start.cmd 或 python launch.py 启动，不要直接双击 HTML。地图底图和未命中的时刻表仍需联网。

### 华中扩展
新增湖南、湖北、河南的本地铁路路网，覆盖范围增至23个区域。使用与1.0相同日期的OSM提取包，保留原始节点连接湘粤、鄂湘、豫鄂、豫冀跨省线路。tests/central-networks.cjs验证长沙南—广州南／深圳北及带途经站的路线，测试禁止外部寻路请求。已发布的v1.0保留原版本，本次扩展包含在Release 1.1、main分支及在线页面。

分享图片显示当前可见且已生成行程的时间范围（含跨日到达）、铁路与航空段数、总里程。缺少日期的行程单独注明；里程优先使用表内正数里程，缺失时铁路按轨迹长度、航班按机场间大圆距离估算并注明估算段数。

Batch generation bounds in-memory regional and worker network caches, releases idle workers after completion, and keeps only reachable candidate traces between timetable stops. Low-memory devices use one generation worker. Large batches refresh previews at five-second intervals; final results remain complete.


车站沿革与历史端点：
- 从缓存地区 OSM 源文件保留当前名、旧名、带年代的旧名、稳定标识、运营方和停用状态，生成 `data/station-history/index.json`；更新脚本同时更新沿革数据。
- 同一稳定实体有唯一近邻现址时使用现址；明确的跨实体替代关系单独保存来源，不把两站强行合并为同一历史车站。
- 有明确停用标记且没有已知替代站时，最多尝试旧址 3 公里内真实轨道的连通候选；不创造铁路边，不按最近站名猜迁址。
- 原始行程名称与营业停站不改写；沿革数据版本参与轨迹缓存键。人工坐标优先。
- 数据缺失、不唯一或旧址周围没有可用轨道时仍可能无法生成；缺少车站搜索结果不等于停用。OSM 的沿革标记并非完整历史档案。
