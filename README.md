# 春秋左传人物图谱

一个面向《左传》读者的开源查阅工具。覆盖鲁隐公元年至鲁哀公二十七年的 255 个纪年条目，含 3,243 条人物索引和 365 条附有出处的明确关系。

- **查人物**支持人名和别名检索、国别筛选、纪年对照与原文定位。打开 `dist/people.html`。
- **关系总览**支持全书和五个时段。点击人物展开连线，再点一次收起。节点大小随当前筛选的连接人数变化。打开 `dist/index.html`。

## 下载与本地打开

下载 [`dist/downloads/zuozhuan-atlas.zip`](dist/downloads/zuozhuan-atlas.zip) 并解压，双击 `index.html`。也可以从 GitHub 的 **Code → Download ZIP** 下载整个仓库，解压后打开 `dist/index.html`。保留同目录下的 JavaScript 和 CSS 文件。图谱可离线使用，跳转外部原文时需要联网。

## 开发与部署

`dist/` 同时包含网页源码和可直接托管的静态文件。两页共用 `atlas-data.js`。修改后直接刷新浏览器即可，或将 `dist/` 发布到静态托管服务。更新离线包时，从仓库根目录运行 `python scripts/package-offline.py`。

## 资料与许可

代码采用 [MIT License](LICENSE)。电子文本与历史资料分别按各来源许可使用，详见[署名与资料许可](DATA-LICENSE.md)。图中的同段连线只表示两条索引在同一原文段落命中，书中见载年次可含追叙。
