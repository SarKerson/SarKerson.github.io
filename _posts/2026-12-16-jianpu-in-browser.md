---
layout: post
title: "从谱面图像到可编辑乐谱：数字简谱的结构识别与视觉复核"
description: "以《Autumn in New York》为例，分析减时线、八度点和延音线如何组成音乐事件，以及如何用 AutoResearch 检验整页识别的可靠性。"
date: 2026-12-16 22:00:00 +0800
author: Eric.Y
catalog: true
edited_article: true
plate: /img/posts/jianpu/melody.svg
plate_alt: "首小节五个音的时值与相对高低。横轴为四拍，前四个音各半拍，低音 C 占两拍。"
demo: /pages/jianpu/
tags: [光学乐谱识别, 计算机视觉, AutoResearch, WebAssembly]
---

一页简谱上，所有普通音都读对了，整页还能错在哪里？

在最后一轮独立测试中，系统读对了 600 页合成谱的正文，却有两页没能交付。一页漏掉了第二行开头的起始反复，另一页多出了一条跨小节的弧线。把它们弹出来，前一页可能会少演奏一段，后一页会改变音与音之间的连接。逐个检查音高和时值，找不到这两处错误。

这给光学乐谱识别（Optical Music Recognition，OMR）提出了两个可以分别检验的问题。第一，怎样从像素恢复音符之间的关系？第二，在看不到标准答案时，系统凭什么把一份草稿交给使用者？

本文以单声部数字简谱识别实验为例，说明七个模块如何协作，以及如何用 AutoResearch 组织候选版本的比较。读者可以在[简谱识别](/pages/jianpu/)复现基础正文的例子。后半篇的独立复核、整谱交付和封存评测来自完整研究系统，网页版尚未接入这些能力。

## 一、从一个小节观察识别过程

[简谱识别](/pages/jianpu/)的样谱取自 Vernon Duke 创作的《Autumn in New York》。我依据 [John Fries 编配版的公开预览](https://www.sheetmusicplus.com/en/product/autumn-in-new-york-22120017.html)，把开头两个小节的主旋律转写成首调数字简谱，保留原调与节奏，省略上方的和弦标记。这里只用这段短谱例分析图像识别。

第一小节的五个音依次是 A、G、F、D、C。以 F 为 1，前三个音写作 3、2、1，接下来两个音继续下行，写成下方带点的 6 和 5。漏掉这两个点，旋律就会在 1 之后突然向上跳。即使识别器把五个数字都读对了，唱出来仍然不对。

<iframe src="/pages/jianpu/measure.html?v=trace3" title="交互图一，查看 Autumn in New York 第一小节的数字、减时线、八度点与延音线" width="100%" height="350" style="display:block;border:0;margin:24px 0 8px"></iframe>

*图 1　第一小节的识别轨迹。点击上方四个选项切换证据。后文所有原理图均可点击放大。框线取自普通模式的实际输出，为便于阅读向外扩展了一个像素。[单独打开图例](/pages/jianpu/measure.html)*

横线在这一小节里有两种相反的作用。数字下方的横线让音变短，数字右侧的横线让音变长。识别器需要知道每条线相对数字的位置，以及它究竟影响哪几个音。

<figure class="research-figure score-diagram" id="figure-2">
<a class="figure-open" href="/img/posts/jianpu/duration.svg" target="_blank" rel="noopener" aria-label="放大查看从五次发音还原四拍"><img src="/img/posts/jianpu/duration.svg" alt="从五次发音还原四拍。横条宽度按拍长绘制。前四个音各占半拍，最后一个音持续两拍。数字下方的点改变音高，不改变横条宽度。" width="1600" height="704" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 2　从五次发音还原四拍</span>横条宽度按拍长绘制。前四个音各占半拍，最后一个音持续两拍。数字下方的点改变音高，不改变横条宽度。</figcaption>
</figure>

| 图像证据 | 归属关系 | 对旋律的影响 |
| --- | --- | --- |
| 3、2 下方共用一条线，1、6 下方共用另一条 | 两条线分别关联两个事件 | 前四个音各占半拍 |
| 6 的点在减时线下方，5 的点紧挨数字下方 | 两个点分别归属第 4、5 个事件 | D 和 C 都比基准音区低一个八度 |
| 5 右侧的短横线位于数字中部高度 | 给第 5 个事件增加一拍 | 低音 5 持续两拍，第一小节共四拍 |

系统用 JPT 文本记录事件。以 `6@-1:1/8` 为例，6 表示音级，−1 表示相对八度，1/8 表示八分音符时值。下方是第一小节的输出。

```text
JPT/0.1; key=F; meter=4/4; tonic_octave=?
| 3@0:1/8 2@0:1/8 1@0:1/8 6@-1:1/8 5@-1:1/2 |
```

第二小节用八分休止符 0 起拍。末尾的三个音是 D、D、C，在 F 调简谱里写作 6、6、5。把两小节合在一起，得到 11 个音符和 1 个休止符。谱头的 `key=F` 给出了调名，`tonic_octave=?` 表示简谱没有指定主音的绝对八度。它不影响 6 和 5 下方两个点表达的相对音高。

## 二、七个模块如何分工

完整系统有两条时间线。用户上传一张图时，M2 至 M5 产生和复核草稿，M6 决定是否交付。研究阶段，M1 准备可评分的数据，M6 在独立进程中核对答案，M7 决定下一轮实验保留哪个版本。

<figure class="research-figure score-diagram" id="figure-3">
<a class="figure-open" href="/img/posts/jianpu/system.svg" target="_blank" rel="noopener" aria-label="放大查看识别与评测的数据边界"><img src="/img/posts/jianpu/system.svg" alt="识别与评测的数据边界。箭头表示数据流。识别器拿到原图与冻结资产，评测器在判定完成后才能对照参考答案。" width="1600" height="968" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 3　识别与评测的数据边界</span>箭头表示数据流。识别器拿到原图与冻结资产，评测器在判定完成后才能对照参考答案。</figcaption>
</figure>

### M1　数据生成与真值验证

从一份已知结构的乐谱生成图片，同时保留事件顺序、音符时值、记号及其端点。这样既能问「图上有没有弧线」，也能问「它连接的是哪两个音」。

<figure class="research-figure score-diagram" id="figure-4">
<a class="figure-open" href="/img/posts/jianpu/reference.svg" target="_blank" rel="noopener" aria-label="放大查看M1　同一份连接关系，两种渲染结果"><img src="/img/posts/jianpu/reference.svg" alt="M1　同一份连接关系，两种渲染结果。示意图。源谱要求弧线跨过小节线连接 7 与 6。若成图没有留下这条弧线，直接按源谱评分会把排版问题算成识别错误。" width="1600" height="612" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 4　M1　同一份连接关系，两种渲染结果</span>示意图。源谱要求弧线跨过小节线连接 7 与 6。若成图没有留下这条弧线，直接按源谱评分会把排版问题算成识别错误。</figcaption>
</figure>

源谱写了某个记号，排版后仍可能被遮挡或裁掉。因此还要回到最终图像，核对参考关系有没有可见依据。通过验证后，评测侧保存答案，识别侧只能拿到图片和事先冻结的模型资产。否则评测很容易把读取排版信息的能力误算成读谱能力。

### M2　页面定位与小节完整性

先确定谱头、谱行与小节边界，再给后续模块提供原图坐标。定位错误会改变后续模块能看到的内容。例如，首行最右侧两个音和一条竖线被漏掉，而这两个音恰好组成完整的一小节，剩余各小节依然能通过拍长检查。

<figure class="research-figure score-diagram" id="figure-5">
<a class="figure-open" href="/img/posts/jianpu/coverage.svg" target="_blank" rel="noopener" aria-label="放大查看M2　为什么拍长检查会漏掉一整节"><img src="/img/posts/jianpu/coverage.svg" alt="M2　为什么拍长检查会漏掉一整节。构造示例。第一节两个八分音符加一个四分休止符恰好两拍。只有把原图中的小节边界和已读范围对齐，才能发现右侧未覆盖的区域。" width="1600" height="636" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 5　M2　为什么拍长检查会漏掉一整节</span>构造示例。第一节两个八分音符加一个四分休止符恰好两拍。只有把原图中的小节边界和已读范围对齐，才能发现右侧未覆盖的区域。</figcaption>
</figure>

因此需要分别检查「已读小节是否完整」和「原图上是否还有未读的小节」。前者可以用时值求和判断，后者必须回看页面布局。这也是 M5 需要另一次视觉读取的原因。

### M3　符号感知与定位

在谱行中寻找数字、升降号、点、横线和小节线等可见对象。每个对象都带位置，位置决定它可能参与哪些关系。例如，数字下方的点可能表示低八度，数字右侧的点可能延长时值；附近的歌词笔画还可能被误当成点。

<figure class="research-figure score-diagram" id="figure-6">
<a class="figure-open" href="/img/posts/jianpu/pixels.svg" target="_blank" rel="noopener" aria-label="放大查看M3　从原始像素提取位置"><img src="/img/posts/jianpu/pixels.svg" alt="M3　从原始像素提取位置。左图放大样谱局部，减时线向左延伸至画面之外。右侧依次给出原图的横、纵坐标范围，单位为像素。" width="1600" height="696" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 6　M3　从原始像素提取位置</span>左图放大样谱局部，减时线向左延伸至画面之外。右侧依次给出原图的横、纵坐标范围，单位为像素。</figcaption>
</figure>

这一阶段保留对象和边界框。若用户怀疑一个音读错了，系统可以指出当时看的是哪块区域，后续实验也能区分「漏掉了点」和「看到了点，但分给了另一个音」。

### M4　从图元关系编译乐谱

把空间上相邻的对象组织成可以按顺序演奏的事件。减时线会改变一组音的时值，八度点修饰单个音，跨小节弧线则需要两个端点。三类关系需要分别表达。

<figure class="research-figure score-diagram" id="figure-7">
<a class="figure-open" href="/img/posts/jianpu/ownership.svg" target="_blank" rel="noopener" aria-label="放大查看M4　从笔画到事件的归属关系"><img src="/img/posts/jianpu/ownership.svg" alt="M4　从笔画到事件的归属关系。以第一小节后三个音为例。一条减时线同时作用于 1 和 6，低音 5 右侧的延音线把它延长至两拍。" width="1600" height="692" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 7　M4　从笔画到事件的归属关系</span>以第一小节后三个音为例。一条减时线同时作用于 1 和 6，低音 5 右侧的延音线把它延长至两拍。</figcaption>
</figure>

编译器按行和小节组织事件，计算时值，保留关系与原图坐标。基础正文可以导出 JPT；完整研究版还使用结构化乐谱保存反复、房号、连音线等信息。若简化成正文会丢失演奏信息，就不能用正文代替完整乐谱。

### M5　独立视觉复核

假设初读已经漏掉一整小节。把现有事件重新排序，或把拍长再算一遍，都无法找回消失的两个音。复核分支需要重新观察原图，独立形成一份对谱行、小节和正文的判断，再与初读对照。

<figure class="research-figure score-diagram" id="figure-8">
<a class="figure-open" href="/img/posts/jianpu/second-read.svg" target="_blank" rel="noopener" aria-label="放大查看M5　用独立读取发现关系冲突"><img src="/img/posts/jianpu/second-read.svg" alt="M5　用独立读取发现关系冲突。示意图。两份草稿都读到了 7、6、5，只有一份保留了首尾之间的连接。单独比较数字序列，差异为零。" width="1600" height="666" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 8　M5　用独立读取发现关系冲突</span>示意图。两份草稿都读到了 7、6、5，只有一份保留了首尾之间的连接。单独比较数字序列，差异为零。</figcaption>
</figure>

对于演奏记号，还要检查支撑该关系的图像证据。一个点有没有被同时解释成八度点和断奏？一条弧线是否真的连接了预测的两个音？复核可以修正草稿，也可以留下无法解释的分歧，交给下一步处理。

### M6　在线交付与离线评分

在线判定能看到草稿、结构检查结果和不同读取路径之间的分歧。证据充分时交付，存在冲突时保留草稿、问题和待核区域。离线评分器在决定已经作出之后，才把预测和参考答案进行比较。

这个顺序很重要。以末轮两张待核页为例，运行日志记录了不同读取路径在谱行上的分歧。评测后逐项对照参考结构，才定位到漏反复与多弧线。系统发出了有用的警告，但当时并没有准确说出最终错因。

<figure class="research-figure score-diagram" id="figure-9">
<a class="figure-open" href="/img/posts/jianpu/decision.svg" target="_blank" rel="noopener" aria-label="放大查看M6　触发待核的证据与事后发现的错误"><img src="/img/posts/jianpu/decision.svg" alt="M6　触发待核的证据与事后发现的错误。末轮两张待核页的日志摘要。在线阶段发现读取结果存在分歧，具体错在何处由评测后的结构比对确认。" width="1600" height="724" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 9　M6　触发待核的证据与事后发现的错误</span>末轮两张待核页的日志摘要。在线阶段发现读取结果存在分歧，具体错在何处由评测后的结构比对确认。</figcaption>
</figure>

### M7　实验选择与版本管理

这个模块处理一批实验记录。输入包括每页输出、错误类型、候选版本和运行时间。输出是一项可追溯的决定，保留当前版本、接受新版本，或冻结候选并进入独立测试。普通用户选一次图片不会触发训练，也不会更新线上识别器。

<figure class="research-figure score-diagram" id="figure-10">
<a class="figure-open" href="/img/posts/jianpu/ranking.svg" target="_blank" rel="noopener" aria-label="放大查看M7　候选版本的比较次序"><img src="/img/posts/jianpu/ranking.svg" alt="M7　候选版本的比较次序。上方是版本比较顺序，较弱组指正确交付数较少的一组。下方用选样实验说明第一项的作用。两组正确交付数相同，错误放行数相差 15 页。" width="1600" height="784" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 10　M7　候选版本的比较次序</span>上方是版本比较顺序，较弱组指正确交付数较少的一组。下方用选样实验说明第一项的作用。两组正确交付数相同，错误放行数相差 15 页。</figcaption>
</figure>

## 三、AutoResearch 如何把错页变成实验

[Karpathy 的 autoresearch](https://github.com/karpathy/autoresearch/blob/master/program.md) 把修改程序、运行实验、读取指标和保留结果组织成循环。本项目借鉴了这个工作方式。研究代理负责提出假设和修改候选代码，固定程序负责从原始 PNG 复跑、计分和记录结果。

### 一次迭代如何开始

首轮独立测试出现过这样一页谱。开头是 D 调，第二行第三小节转为 A 调。程序认识这两个字母，却把段内的 A 当成全曲起始调。只按「调号识别错误」统计，很容易把精力都花在字母识别上。

<figure class="research-figure score-diagram" id="figure-11">
<a class="figure-open" href="/img/posts/jianpu/scope.svg" target="_blank" rel="noopener" aria-label="放大查看一次错页如何转化为可检验的假设"><img src="/img/posts/jianpu/scope.svg" alt="一次错页如何转化为可检验的假设。按记录重构位置，数字仅示意。旧版把段内的 A 当成全曲调号。候选方案需要恢复两个起点，并在无换调的页面上检查是否引入新错。" width="1600" height="762" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 11　一次错页如何转化为可检验的假设</span>按记录重构位置，数字仅示意。旧版把段内的 A 当成全曲调号。候选方案需要恢复两个起点，并在无换调的页面上检查是否引入新错。</figcaption>
</figure>

把错误写成一个可以推翻的假设，下一步就清楚了。**如果主要问题是调号的作用范围，那么分别检查页头与段内位置，应当能修正这张图，同时保住没有换调的谱页。**

已经看过的错页可以验证修复，却不能再充当新证据。下一轮要把它放入回归检查，同时换一批此前没有看过的作品，检验新版是否还会犯类似错误。

### 一轮搜索如何结束

<figure class="research-figure score-diagram" id="figure-12">
<a class="figure-open" href="/img/posts/jianpu/loop.svg" target="_blank" rel="noopener" aria-label="放大查看AutoResearch 的开发循环与独立验收"><img src="/img/posts/jianpu/loop.svg" alt="AutoResearch 的开发循环与独立验收。已看过的失败页可以进入回归测试。正式验收另取新作品，候选冻结之后才开封。" width="1600" height="784" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 12　AutoResearch 的开发循环与独立验收</span>已看过的失败页可以进入回归测试。正式验收另取新作品，候选冻结之后才开封。</figcaption>
</figure>

1. **锁定比较条件。** 固定评测器、输入清单和训练资产。给候选编号，记录假设以及源码和模型的摘要值，保留上一版。
2. **复跑全部开发页。** 每次从原图开始。单页修复之外，还要检查已有基础谱是否退化。开发评测子进程有 300 秒超时上限，这只是执行预算。
3. **按风险排序。** 先比较错误放行数，再比较表现较差一组的正确交付数、总正确交付数，最后比较第 95 百分位延迟。平局保留旧版。这样可以防止平均分掩盖某一类谱面的退化。
4. **冻结并验收。** 选定候选后再开封新作品。完整研究版的末轮标准要求模拟印刷和模拟数字各 300 页，每组至少正确交付 298 页，静默错读与运行错误均为零。

搜索还会产生值得记录的负结果。一次独立的检测器选样对照中，两组 YOLO26n 都使用 128 张训练图、160 个训练批次。随机选样和按失败类型选样都只正确交付了 256 张开发图中的 3 张；后者的静默错读却从 39 张增至 54 张。这个预算下没有证据支持继续采用定向选样。能记录并淘汰这类方案，是实验循环的实际价值。

## 四、哪些模块确实改变了结果

### 固定同一批图，逐项移除组件

在同一批 240 张开发图上，以末轮版本为基准，每次移除一个组件或一组复核步骤，重新执行交付判定。下图和表格把「自动交付但整谱与参考不符」记作静默错读。每一行后三列之和均为 240。

<figure class="research-figure score-diagram" id="figure-13">
<a class="figure-open" href="/img/posts/jianpu/ablation.svg" target="_blank" rel="noopener" aria-label="放大查看同一批开发页上的组件消融"><img src="/img/posts/jianpu/ablation.svg" alt="同一批开发页上的组件消融。每行共 240 页，右侧依次为正确交付、待核、静默错读的页数。移除独立正文读取和移除 Dolce 都减少了正确交付，但风险构成不同。" width="1600" height="980" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 13　同一批开发页上的组件消融</span>每行共 240 页，右侧依次为正确交付、待核、静默错读的页数。移除独立正文读取和移除 Dolce 都减少了正确交付，但风险构成不同。</figcaption>
</figure>

| 实验条件 | 正确交付 | 待核 | 静默错读 |
| --- | ---: | ---: | ---: |
| 完整系统 | 240 | 0 | 0 |
| 移除独立正文读取 | 142 | 29 | 69 |
| 移除外部引擎 Dolce | 175 | 65 | 0 |
| 移除末轮四项复核 | 214 | 5 | 21 |
| 仅移除跨小节弧线恢复 | 237 | 0 | 3 |
| 仅移除调名重读 | 240 | 0 | 0 |

移除独立正文读取后，少交付的 98 页里有 69 页仍被当成正确结果交给了用户。移除 Dolce 后，少交付的 65 页全部进入待核。两种改动都会降低正确交付数，用户承担的代价却不同。前者需要用户自己发现错误，后者明确要求用户多检查一些页面。

另一个容易误读的结果是，去掉末轮四项复核，240 页正文依然全部正确，整谱却只正确交付了 214 页。单看音符级别的指标，会漏掉这 26 页差异。反过来，调名重读在这批图上的独立增益为零。修复过某一张错页，并不能保证在另一批图上有可测量的收益。

### 更换作品，检验冻结版本

三轮独立测试各使用 600 个新作品，每轮各含 300 页模拟印刷谱和 300 页模拟数字谱。前两轮即使没有通过，原始成绩也保留在记录中。

| 冻结版本 | 正确交付 | 待核 | 静默错读 | 验收 |
| --- | ---: | ---: | ---: | --- |
| trial04 | 595 | 0 | 5 | 未通过 |
| trial05 | 598 | 0 | 2 | 未通过 |
| trial06 | 598 | 2 | 0 | 通过 |

后两轮正确交付数相同。末轮让两张有问题的草稿进入了待核，满足了风险约束。由于作品已经更换，不能用这两行直接证明某项代码修改消除了两次错误。

还有一个更直接的对照。固定末轮的 600 份草稿，如果全部放行，用户会得到 598 份正确结果和 2 份错误结果。执行冻结的交付检查，用户仍得到 598 份正确结果，另外 2 份转为待核。**这次检查改变了错误如何暴露给用户，没有提高草稿本身的正确率。**

<figure class="research-figure score-diagram" id="figure-14">
<a class="figure-open" href="/img/posts/jianpu/risk.svg" target="_blank" rel="noopener" aria-label="放大查看固定预测，单独改变放行条件"><img src="/img/posts/jianpu/risk.svg" alt="固定预测，单独改变放行条件。同一批草稿中，598 份正确结果在两种条件下都能交付。启用检查后，两份错误草稿进入待核，自动交付的分母也变为 598。" width="1600" height="744" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 14　固定预测，单独改变放行条件</span>同一批草稿中，598 份正确结果在两种条件下都能交付。启用检查后，两份错误草稿进入待核，自动交付的分母也变为 598。</figcaption>
</figure>

末轮模拟印刷组正确交付 298/300，模拟数字组为 300/300。合计正确交付率 99.67%，单轮 Wilson 95% 区间为 98.79%–99.91%。这一区间未对多轮尝试作校正。合成谱的版式与噪声受生成条件限制，不能把这个比例套用到手机拍照、手写谱或任意真实出版物上。

## 五、浏览器里可以复现什么

[简谱识别](/pages/jianpu/)提供普通模式的读谱、逐行核对和正文导出。发布前先生成字形模板，用户选图后，由 Web Worker 加载 [Pyodide](https://pyodide.org/en/stable/usage/webworker.html)、NumPy、Pillow 和 OpenCV。图片在浏览器内处理，首次使用需要联网下载运行环境。

<figure class="research-figure score-diagram" id="figure-15">
<a class="figure-open" href="/img/posts/jianpu/browser.svg" target="_blank" rel="noopener" aria-label="放大查看识别引擎如何进入浏览器"><img src="/img/posts/jianpu/browser.svg" alt="识别引擎如何进入浏览器。网络传输的是程序与模板。用户选图后，页面把文件交给本地 Worker，拿回可定位的结果和可下载的谱文。" width="1600" height="856" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 15　识别引擎如何进入浏览器</span>网络传输的是程序与模板。用户选图后，页面把文件交给本地 Worker，拿回可定位的结果和可下载的谱文。</figcaption>
</figure>

这份谱例也暴露了识别器的局限。最初排版时，正文已经正确，堆叠的拍号却被读成问号。调整拍号字形和间距后，原识别器读出了 F 调和 4/4 拍。这个例子适合观察图元归属；它经过排版适配，不能作为对陌生字体的独立测试。

[浏览器对照测试](https://github.com/SarKerson/SarKerson.github.io/blob/master/docs/jianpu/smoke.py)比较页面文本、下载文件和原生 Python 输出。对于《Autumn in New York》，测试还将结果与按参考谱写出的两个小节逐项核对，避免两个运行环境恰好犯同一个错误。

在 Linux 云端机器上，用 Chromium 156 访问本地构建的页面，连续试读这张 1600 × 500 像素的简谱。从点击到显示结果，首次用时 7.032 秒，包含联网加载与初始化；随后五次的中位数为 210 毫秒。首次耗时只有一次观测，网络和设备变化都会影响结果。

本文的同页消融和历轮成绩来自项目实验记录。末轮另用离线校验程序核对了冻结源码摘要、600 张图片、保存的逐页预测和重新计算的评分，没有重新执行完整的桌面推理。图 1 是普通模式已有输出的交互回放，未把研究版的复核能力计入网页功能。

## 结语

回到最初的两个问题。一条横线与两个事件之间的归属关系，决定两个音各唱多久。一次独立读取与初读之间的分歧，决定一页谱是否值得交给用户。前者要求保留像素与乐谱结构之间的联系，后者要求把「读出了什么」与「有多大把握交付」分开评测。

<figure class="research-figure score-diagram" id="figure-16">
<a class="figure-open" href="/img/posts/jianpu/review.svg" target="_blank" rel="noopener" aria-label="放大查看从事件差异回到原图证据"><img src="/img/posts/jianpu/review.svg" alt="从事件差异回到原图证据。教学对照。两份读法只差一个低八度点，时值和拍长都相同。核对时应把视线引向 6 下方的局部区域。" width="1600" height="642" loading="lazy" decoding="async"></a>
<figcaption><span class="figure-label">图 16　从事件差异回到原图证据</span>教学对照。两份读法只差一个低八度点，时值和拍长都相同。核对时应把视线引向 6 下方的局部区域。</figcaption>
</figure>

接下来最值得做的，是在新的真实谱面上同时记录正确交付、静默错读和人工核对用时。只有知道待核提示能否把人带到真正出错的位置，才能判断这套系统为整理一页乐谱节省了多少工作。
