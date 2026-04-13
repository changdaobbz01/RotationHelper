# Rotation Helper

一个无需构建工具的前端小工具，用来读取 `xlsx / xlsm` 文件中的 `昨天排名` 与 `今天排名` 两个 Sheet，并按阈值分类对比前 `10 / 20 / 30 / 40` 的轮动变化。

## 当前能力

- 只解析目标 Sheet，避免一开始就扫描整本工作簿
- 支持阈值分类切换：`无阈值`、`150元阈值`、`浮动阈值`、`130元阈值`
- 默认使用 `浮动阈值`
- 可对比前 `10 / 20 / 30 / 40` 轮动名单
- 输出 `新增 / 持有 / 移出` 以及名次升降
- 提供原始明细查看和搜索过滤

## 桌面版

项目已支持封装为 Windows 桌面应用。

- 桌面启动器源码：`desktop_launcher.py`
- 打包配置：`rotation_helper_desktop.spec`
- 构建脚本：`build_desktop.ps1`

本地构建命令：

```powershell
cd F:\webProject\RotationHelper
powershell -ExecutionPolicy Bypass -File .\build_desktop.ps1 -Clean
```

构建完成后，桌面应用位于：

```text
F:\webProject\RotationHelper\dist\RotationHelperDesktop.exe
```

## 使用方式

1. 直接双击打开 [index.html](./index.html)。
2. 或者在当前目录启动一个静态服务：

```powershell
cd F:\webProject\RotationHelper
python -m http.server 8080
```

然后访问 <http://localhost:8080>。

## 文件结构

- [index.html](./index.html)：页面结构
- [styles.css](./styles.css)：视觉样式
- [app.js](./app.js)：解析与对比逻辑
- [assets/vendor/xlsx.full.min.js](./assets/vendor/xlsx.full.min.js)：本地 SheetJS 解析库
