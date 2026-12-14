# Chat 3D · 用中文改三维模型

[在线体验](https://eaven-wen.github.io/chat-3d/) · [打开工作台](https://eaven-wen.github.io/chat-3d/editor/) · [Dify 演示视频](https://eaven-wen.github.io/chat-3d/media/demo.mp4) · [离线版 ZIP](https://eaven-wen.github.io/chat-3d/offline.zip)

在模型上点一下要改的部位，用中文说出要求。可以看着不同形状选，也可以继续说“改得有点多”，最后把满意的版本导出为 OBJ。

![壶嘴与保护区](media/poster.png)

## 第一次试用

1. 打开工作台，默认选中杯口。发送“高度不变，这里收窄 5%”。原宽 80，预览宽 76。
2. 发送“刚才的改动减半”。切换“本轮起点”“上一步”“修改后”，依次看 80、76、78。回到修改后再点采用。
3. 尝试“这里收窄 99%”。超出范围时可以继续下载上一次采用的 OBJ。
4. 换一份自己的 OBJ，确认朝向，再点要改的地方、要保护的地方。旋转到背面核对选区。关闭页面前导出成品。

网页支持三角面和简单平面多边形，文件上限 12 MiB。可对指定区域收窄、放宽或延伸。当前处理外形，暂不支持指定材料壁厚、加工公差或自动识别任意部件。

## 在线版和 Dify 版

GitHub Pages 提供浏览器本地计算和常用中文指令。打开的 OBJ 保留在浏览器里，无需账号。**在线体验没有调用大模型。** 离线压缩包提供独立的工作台和练习文件。

视频演示的是本机 Dify 版。对于“壶嘴看着还是有点钝，但别拉长”，工作流让同一台 Qwen 模型按两份提示判断改法和限制。网页根据回复生成网格，回传宽度、方向和保护区位移。Dify 核对通过后，使用者决定是否采用。

![真实工作流](media/studio.png)

[下载主工作流](src/本机点选返修.yml) · [本机配置说明](src/先读我.txt) · [录屏的对话记录](src/复算样例/视频对话.json)

本机完整运行需自备 Dify、Node.js、兼容的推理服务及应用密钥。操作目录为 `src`。密钥只在本机服务器使用。仓库不含模型权重或个人凭据。

## 从一座悬山开始

[直接体验《瓶子里的云 · 黄山云境》](https://eaven-wen.github.io/chat-3d/cloud/) · [在项目页中观看](https://eaven-wen.github.io/chat-3d/#cloud)

拖动山体、切换昼夜，或在“石台特写”视角切换“有云”和“空瓶”。原作保留 18 个视角。想修改山底，可以从原作进入三维工作台。

![瓶子里的云与岩尖](media/cloud.png)

《瓶子里的云》里，山底“再尖一点”既可以是向下延伸，也可以是向内收窄。先让人比较两种实际轮廓。如果明确提出锁定高度，直接试收窄。[进入悬山示例](https://eaven-wen.github.io/chat-3d/editor/?model=rock)

## 用文件核对结果

| 场景 | 检查的问题 | 实际结果 |
| --- | --- | --- |
| 四脚凳 | 前后腿重叠会选错吗 | 穿透框选移动了 16 个后腿顶点，只选可见表面时为 0，前腿也只选到表面 |
| 带靠背的椅子 | “刚才收得有点多” | 左前腿宽 5.00 → 4.60 → 4.80，其余三腿、椅面、靠背位移为 0 |
| 灯罩 | 能否换 OBJ 后沿用相同比例操作 | 35.00 → 34.125，减少 2.5% |
| 茶壶 | 5% 的改动减半后，用哪个起点 | V1 宽 1.664640，预览 1.581408，V2 宽 1.623024，相对 V1 减少 2.50% |
| 杯口 | 已采用版能否找回 | 86.4 → 82.08 → 84.24，恢复后导出的 V1 与原文件逐字节相同 |

![茶壶移动点和位移](media/displacement.png)

宽度取同一组选中顶点沿指定轴的最大值减最小值，单位沿用各自文件。茶壶实验中共移动 464 个顶点，壶身、壶把和高度方向最大位移均为 0。[四脚凳复算样例](src/stool/)另附原始模型和两种框选的导出结果。比较前腿上相同的 6 个点，两组宽度都从 0.280 降至 0.273，只有贯穿框选带动了后腿。为保护隐私，公开示例中会话及请求标识统一使用代号，文件摘要按公开副本计算。顶点坐标与三角面未改动。

```sh
cd src
python verify_example.py
python stool/verify_stool.py
node check-fast-route.mjs
node check-dify-mesh-review.mjs
node check-connection.mjs
```

前两项读取真实导出文件，需要 Python 3.9 或更新版本。其余是规则回放和连接模拟，开发环境为 Node.js 24。这些检查只反映测试用例，尚未进行独立的初学者试用。

## 开发

在仓库根目录运行 `python -m http.server 8000 --bind 127.0.0.1`，浏览器打开 `http://127.0.0.1:8000/`。修改工作台源码后运行 `node src/prepare.mjs` 重建 `editor/index.html`。页面与工作台使用相对路径。三维渲染使用 [Three.js](src/legacy/vendor/THREE-LICENSE.txt)。

| 文件 | 负责的功能 |
| --- | --- |
| `index.html`、`viewer.js` | 首页、真实茶壶模型对比 |
| `src/app.mjs`、`src/page.html` | 工作台、对话和采用流程 |
| `src/obj-import.mjs`、`src/picking.mjs`、`src/visible.mjs` | 导入、选区与遮挡处理 |
| `src/engine.mjs`、`src/workspace.mjs` | 变形、测量、版本恢复 |
| `src/bridge.mjs`、`src/server.mjs`、`src/mesh-review.mjs` | Dify 请求、回复匹配和测量核对 |

Eaven · 三维建模科研课堂
