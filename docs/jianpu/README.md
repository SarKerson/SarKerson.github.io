# 简谱识别

Tools 中的「简谱识别」指向 `/pages/jianpu/`。Jekyll 直接复制此目录，部署无需执行 Python。首次识别时 Web Worker 从 jsDelivr 加载 Pyodide 0.29.3、NumPy、Pillow 和 OpenCV，再用本站的 `engine.zip` 在浏览器中处理图片。运行时需要能访问 CDN，关闭页面会释放识别引擎。

识别逻辑来自 私有仓库 `jianpu-eval` 版本 `48614b3` 的 `web_app.py` 普通模式。支持单声部简谱、逐行核对与 JPT 导出。问号表示无法确定的字段。Windows Dolce、冻结版算法轨迹和 Ollama 均未打包。

## 更新和测试

在博客仓库旁放置同级目录 `jianpu-eval`。使用 Python 3.12，安装 numpy、Pillow、opencv-python-headless 和 jsonschema。在博客根目录运行以下命令。

```sh
python -B docs/jianpu/build.py
python -m http.server 8091 --bind 127.0.0.1
```

构建脚本从训练分区生成模板，打包识别模块，并适配上游 JavaScript。网页布局与样式独立维护在 pages/jianpu/index.html 和 styles.css。修改浏览器接口时编辑本目录的 client.js、engine.py 或站点目录的 worker.js。重新生成后一起提交 pages/jianpu 和 docs/jianpu。

另开终端，使用装有 Playwright 和系统 Chromium（/usr/bin/chromium）的同一 Python 环境运行 `python -B docs/jianpu/smoke.py`。测试比较全曲、短例和模型样谱的网页结果、下载文件和本机 Python 输出，并检查无效文件恢复、窄屏布局和页面 POST 请求。

## 文章中的位置扫描和遮挡实验

在仓库根目录使用安装了 NumPy、Pillow 和 OpenCV 的 Python 运行 `python -B docs/jianpu/probe.py > probe.json`。脚本读取公开的 `pages/jianpu/engine.zip` 和两小节短例 `pages/jianpu/sample.png`，无需训练数据。对照 `img/posts/jianpu/probe.json` 时，按解析后的 JSON 对象比较。更换样谱或模板后应重新核对点的坐标、字形分数和封面网格。

网格首格中心为 (354, 296)，向右和向下每格 4 像素。空格表示跳过与已有笔画重叠的窗口。H、D、L 分别是第四个音的高八度、附点和低八度，句点表示该音仍为普通八分音符 6。x 表示其他输出。每个位置都单独执行整页识别。图 16 的遮挡实验独立从原图开始。

## 识别后转调

`pages/jianpu/transpose.js` 每次从原始识别结果计算。选择目标调号时取最近的音程，等距时向上。加减按钮可在上下各 12 个半音内微调。默认“改写音符”，保留原调号并改写音级与八度，调号未知时仅支持这种模式。选择“只改调号”时移动主音并在 JPT 中记录跨八度偏移，数字不变。两种模式都将 ♯7、♭1、♯3、♭4 化为对应自然音。
