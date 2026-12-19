"use strict";

const byId = (id) => document.getElementById(id);
const fileInput = byId("upload-input");
const dropArea = byId("drop-area");
const viewport = byId("preview-viewport");
const image = byId("preview-image");
const marker = byId("selection-box");
const zoomIn = byId("zoom-in");
const zoomOut = byId("zoom-out");
const zoomReset = byId("zoom-reset");
const fileName = byId("file-name");
const placeholder = byId("result-placeholder");
const content = byId("result-content");
const statusLabel = byId("result-status");
const rowList = byId("row-list");
const issueList = byId("issue-list");
const issueSection = byId("issue-section");
const reviewSummary = byId("review-summary");
const viewTitle = byId("view-title");
const viewToggle = byId("view-toggle");
const jptText = byId("jpt-text");
const footer = byId("result-footer");
const feedback = byId("copy-feedback");
const copyButton = byId("copy-button");
const downloadButton = byId("download-button");
const downloadScoreButton = byId("download-score-button");
const traceToggle = byId("trace-toggle");
const traceHint = byId("trace-hint");
const traceView = byId("trace-view");
const traceFrame = byId("trace-frame");
let currentFile = null;
let tracing = false;
let trace = null;

function enableTraceUI() {
  if (typeof traceFrame.contentWindow.startTrace !== "function") return;
  traceToggle.hidden = byId("model-example").hidden = false;
}
traceFrame.addEventListener("load", enableTraceUI);
enableTraceUI();

function setTracing(enabled) {
  tracing = enabled;
  traceToggle.setAttribute("aria-checked", String(enabled));
  traceHint.hidden = !enabled;
  traceHint.textContent = "下一张谱图将记录算法轨迹。可上传图片或试用模型样谱。";
}

function showTrace() {
  if (!tracing || !result) return;
  if (!trace || trace.error) {
    traceHint.textContent = trace?.error || "当前识别服务不支持轨迹。";
    return;
  }
  try {
    traceFrame.contentWindow.startTrace(trace, previewURL, fileName.textContent);
    traceView.showModal();
    traceFrame.focus();
  } catch (error) {
    console.error(error);
    traceHint.textContent = "轨迹展示失败，仍可查看识别结果。";
  }
}

traceView.addEventListener("close", () => {
  traceFrame.contentWindow.clearTrace();
  setTracing(false);
  traceToggle.focus();
});
traceToggle.addEventListener("click", () => {
  setTracing(!tracing);
  if (!tracing || !result) return;
  if (trace) showTrace();
  else if (currentFile) {
    const file = currentFile;
    void readImage(() => file, fileName.textContent);
  }
});
byId("model-example").addEventListener("click", () => {
  setTracing(true);
  void readImage(async (signal) => {
    const response = await fetch("/model-sample.png", { signal });
    if (!response.ok) throw new Error("模型样谱暂不可用。");
    return response.blob();
  }, "合成训练样谱.png");
});

let operation = null;
let previewURL = null;
let result = null;
let activeRegion = null;
let zoom = 1;
let dragDepth = 0;

const maxFileSize = 15 * 1024 * 1024;
const markNames = {
  dot: "附点",
  flat: "降号",
  hold: "延音线",
  lower: "低八度点",
  sharp: "升号",
  underline: "减时线",
  upper: "高八度点",
};
const scoreMarkNames = {
  instrument: "乐器",
  arc: "弧线", breath: "换气", direction: "演奏提示", double_bar: "复小节线",
  ending: "反复结尾", fermata: "延长记号", final_bar: "终止线", glyph: "记号",
  grace: "倚音", intro_brackets: "引子括号", key_change: "换调", meter_change: "换拍",
  mordent: "波音", open_curve: "未闭合弧线", ornament: "装饰音", parentheses: "括号",
  repeat_end: "反复结束", repeat_start: "反复开始", slur: "圆滑线",
  tempo: "速度", tie: "同音延音线",
};
const issueReasons = {
  "The engines disagree on this score row.": "首轮读数有分歧，点击查看对应谱行。",
  "Incomplete score or ambiguous anchors": "谱面不完整或记号归属不明确。",
  "The engines disagree on the number of score rows.": "谱行数量有分歧。",
  "Local refinement unavailable.": "局部复核失败，以下为首轮识别结果。",
  "A layout rectangle is outside the original page.": "谱行定位超出原图范围。",
  "A digit could not be read.": "有音符数字无法辨认。",
  "A written bar has an inconsistent duration.": "小节时值与同页小节不一致。",
  "Digit IDs do not follow reading order.": "音符的阅读顺序不明确。",
  "No readable digits in the score body.": "这个区域没有可辨认的音符数字。",
  "No readable score rows located.": "这张图里没有找到可读的简谱行。",
  "Possible score row outside located bands.": "已定位的谱行之外可能还有一行。",
  "Score rows overlap; reading order is ambiguous.": "谱行位置重叠，阅读顺序不明确。",
};

function explainIssue(reason) {
  if (issueReasons[reason]) return issueReasons[reason];
  const attachment = /^A (.+) has no unique, supported attachment\.$/.exec(reason);
  if (attachment) return `${markNames[attachment[1]] || "符号"}的归属不明确。`;
  const marks = /^Event (\d+) has unsupported or contradictory marks\.$/.exec(reason);
  if (marks) return `第 ${marks[1]} 个音的标记存在冲突或超出支持范围。`;
  if (typeof reason === "string" && /[\u4e00-\u9fff]/.test(reason)) return reason;
  return "这里有需要核对的符号或谱行。";
}

function showPlaceholder(title, detail, state = "") {
  placeholder.hidden = false;
  content.hidden = true;
  statusLabel.hidden = true;
  footer.hidden = true;
  byId("placeholder-title").textContent = title;
  byId("placeholder-detail").textContent = detail;
  byId("result-icon").className = `empty-icon result-icon ${state}`;
}

function syncZoom() {
  const available = !viewport.hidden && image.naturalWidth > 0;
  zoomIn.disabled = !available || zoom >= 3;
  zoomOut.disabled = !available || zoom <= 0.5;
  zoomReset.disabled = !available;
  zoomReset.textContent = zoom === 1 ? "适应" : `${Math.round(zoom * 100)}%`;
  if (!available) return;
  const fitWidth = Math.min(
    viewport.clientWidth - 36,
    (viewport.clientHeight - 36) * image.naturalWidth / image.naturalHeight,
  );
  image.style.width = `${Math.max(1, Math.floor(fitWidth * zoom))}px`;
}

function setPreview(file) {
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = file ? URL.createObjectURL(file) : null;
  viewport.hidden = true;
  byId("preview-empty").hidden = false;
  viewport.scrollTop = 0;
  viewport.scrollLeft = 0;
  marker.hidden = true;
  zoom = 1;
  if (previewURL) image.src = previewURL;
  else image.removeAttribute("src");
  syncZoom();
}

function centerMarker() {
  if (marker.hidden || viewport.hidden) return;
  const frame = viewport.getBoundingClientRect();
  const box = marker.getBoundingClientRect();
  viewport.scrollBy({
    left: (box.left + box.right) / 2 - (frame.left + frame.right) / 2,
    top: (box.top + box.bottom) / 2 - (frame.top + frame.bottom) / 2,
  });
}

function paintRegion() {
  if (!activeRegion || !result || viewport.hidden) {
    marker.hidden = true;
    return;
  }
  const { box, issue } = activeRegion;
  const [width, height] = result.image_size;
  const [left, top, right, bottom] = box;
  marker.style.left = `${100 * left / width}%`;
  marker.style.top = `${100 * top / height}%`;
  marker.style.width = `${100 * (right - left) / width}%`;
  marker.style.height = `${100 * (bottom - top) / height}%`;
  marker.classList.toggle("issue", issue);
  marker.hidden = false;
}

function selectRegion(button, box, issue = false) {
  activeRegion?.button.setAttribute("aria-pressed", "false");
  button.setAttribute("aria-pressed", "true");
  activeRegion = { button, box, issue };
  paintRegion();
  centerMarker();
  if (!viewport.hidden) byId("preview-panel").scrollIntoView({ block: "nearest" });
}

function changeZoom(nextZoom) {
  zoom = nextZoom;
  syncZoom();
  centerMarker();
}

function validBox(box) {
  return Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) &&
    box[0] < box[2] && box[1] < box[3];
}

function regionButton(label, detail, box, issue) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = issue ? "issue-item" : "row-item";
  button.setAttribute("aria-pressed", "false");
  button.disabled = !validBox(box);
  const index = document.createElement("span");
  index.className = "row-index";
  index.textContent = label;
  const description = document.createElement("span");
  description.className = issue ? "issue-detail" : "row-notes";
  if (typeof detail === "string") description.textContent = detail;
  else description.append(detail);
  const arrow = document.createElement("span");
  arrow.className = "row-arrow";
  arrow.setAttribute("aria-hidden", "true");
  if (!button.disabled) arrow.textContent = "↗";
  button.append(index, description, arrow);
  button.addEventListener("click", () => selectRegion(button, box, issue));
  return button;
}

function scorePreview(measures) {
  const score = document.createElement("span");
  score.className = "notation";
  for (const notes of measures) {
    const measure = document.createElement("span");
    measure.className = "measure";
    for (const note of notes) {
      const unit = note.durationText ? document.createElement("span") : measure;
      const pitch = document.createElement("span");
      pitch.className = `pitch beams-${note.underline ?? 0}`;
      const digit = document.createElement("span");
      digit.className = "pitch-digit";
      digit.textContent = note.degree;
      if (note.octave) {
        const dots = document.createElement("span");
        dots.className = note.octave > 0 ? "octave above" : "octave below";
        dots.textContent = "•".repeat(Math.abs(note.octave));
        dots.setAttribute("aria-hidden", "true");
        pitch.append(dots);
      }
      if (note.accidental) {
        const sign = document.createElement("span");
        sign.className = "accidental";
        sign.textContent = note.accidental === "#" ? "♯" : "♭";
        pitch.append(sign);
      }
      pitch.append(digit);
      unit.append(pitch);
      if (note.dotted || note.holds) {
        const duration = document.createElement("span");
        duration.className = "duration";
        duration.textContent = (note.dotted ? "·" : "") + " –".repeat(note.holds);
        unit.append(duration);
      }
      if (note.durationText) {
        unit.className = "pitch-unit";
        const duration = document.createElement("small");
        duration.className = "duration-fraction";
        duration.textContent = note.durationText;
        duration.title = "时值（全音符的分数）";
        unit.append(duration);
        measure.append(unit);
      }
    }
    score.append(measure);
  }
  return score;
}

function tokenNote(token) {
  const match = /^([b#]?)([0-7])@([+-]?\d+):(\d+\/\d+)$/.exec(token);
  if (!match) return { degree: "?", octave: 0 };
  const [, accidental, degree, octave, durationText] = match;
  const note = { accidental, degree, octave: Math.max(-4, Math.min(4, Number(octave))) };
  const [num, den] = durationText.split("/").map(Number);
  const base = num === 3 ? den / 2 : den;
  if ((num === 1 || num === 3) && [4, 8, 16].includes(base)) {
    return { ...note, underline: Math.log2(base / 4), dotted: num === 3 };
  }
  return { ...note, durationText };
}

function richNotation(score, index, legacy) {
  const bars = score.rows[index];
  if (!bars) return null;
  if (score.notation?.[index]) return score.notation[index];
  const legacyBars = legacy?.body_jpt?.split(/\r?\n/).slice(1).join(" ").split("|")
    .map((bar) => bar.trim()).filter(Boolean).map((bar) => bar.split(/\s+/));
  if (legacy?.notation && JSON.stringify(bars) === JSON.stringify(legacyBars)) return legacy.notation;
  return bars.map((bar) => bar.map(tokenNote));
}

function markButton(mark, rowBox) {
  const name = Object.hasOwn(scoreMarkNames, mark.kind) ? scoreMarkNames[mark.kind] : "演奏记号";
  const value = mark.kind === "grace" && Array.isArray(mark.value)
    ? mark.value.map((note) => tokenNote(note).degree).join(" ")
    : typeof mark.value === "string" || typeof mark.value === "number" ? mark.value : "";
  const [, bar, event] = mark.at;
  const label = event > 0 ? `第 ${bar} 小节 · 第 ${event} 音` : `第 ${bar} 小节`;
  const end = mark.end;
  const endLabel = end ? ` → ${end[0] !== mark.at[0] ? `第 ${end[0]} 行 ` : ""}第 ${end[1]} 小节${end[2] > 0 ? `第 ${end[2]} 音` : ""}` : "";
  const precise = validBox(mark.box_xyxy) && mark.position_precision !== "row";
  const fallback = validBox(rowBox);
  const detail = [name, value].filter((part) => part !== "").join(" ") + endLabel;
  const button = regionButton(label, detail + (precise ? "" : fallback ? " · 定位整行" : " · 位置待核"),
    precise ? mark.box_xyxy : rowBox, mark.status === "review" || mark.status === "unresolved");
  button.classList.add("mark-item");
  return button;
}

function makeRow(number, notation, box, marks) {
  const row = regionButton(`第 ${number} 行`,
    notation ? scorePreview(notation) : validBox(box) ? "未能转写，点击查看原图。" : "未能转写。",
    box, false);
  if (!marks.length) return row;
  const item = document.createElement("div");
  item.className = "score-row";
  const list = document.createElement("div");
  list.className = "row-marks";
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", `第 ${number} 行的演奏记号`);
  list.append(...marks.map((mark) => markButton(mark, box)));
  item.append(row, list);
  return item;
}

function canExportJpt(reading) {
  if (!reading?.body_jpt) return false;
  return reading.score
    ? reading.score_status === "delivered" && reading.jpt_lossless === true
    : reading.body_status === "delivered";
}

function setJptView(show) {
  viewTitle.textContent = show ? "整页 JPT" : "简谱预览";
  viewToggle.textContent = show ? "返回简谱预览" : "查看 JPT";
  viewToggle.setAttribute("aria-expanded", String(show));
  jptText.hidden = !show;
  rowList.hidden = show;
}

function showResult(reading) {
  result = reading;
  const score = reading.score;
  const delivered = score ? reading.score_status === "delivered" : canExportJpt(reading);
  const jptAvailable = canExportJpt(reading);
  const rows = score ? score.rows.map((_, index) => {
    const legacy = reading.rows.find((row) => row.row === index + 1);
    return { row: index + 1, notation: richNotation(score, index, legacy),
      box_xyxy: score.row_boxes?.length === score.rows.length ? score.row_boxes[index] : null };
  }) : reading.rows;
  const issues = reading.score_issues ?? reading.body_issues;
  const marks = new Map();
  for (const mark of score?.marks ?? []) {
    const row = mark.at?.[0];
    if (!rows[row - 1]) continue;
    if (!marks.has(row)) marks.set(row, []);
    marks.get(row).push(mark);
  }
  placeholder.hidden = true;
  content.hidden = false;
  statusLabel.hidden = false;
  statusLabel.textContent = delivered ? "已生成简谱" : "待核 · 整页未完成";
  statusLabel.classList.toggle("review", !delivered);
  byId("score-key").textContent = (score ?? reading.header).key || "?";
  byId("score-meter").textContent = (score ?? reading.header).meter || "?";
  byId("score-rows").textContent = rows.length;
  rowList.replaceChildren(...rows.map((row) =>
    makeRow(row.row, row.notation, row.box_xyxy, marks.get(row.row) ?? [])));
  rowList.querySelectorAll(".row-item:not(.mark-item)").forEach((button, i) => {
    const boxes = score?.digit_boxes?.[i];
    const pitches = button.querySelectorAll(".pitch");
    if (!boxes || boxes.length !== pitches.length) return;
    pitches.forEach((pitch, j) => {
      if (!validBox(boxes[j])) return;
      pitch.title = `定位第 ${i + 1} 行第 ${j + 1} 个音`;
      pitch.addEventListener("click", (event) => {
        event.stopPropagation();
        selectRegion(button, boxes[j]);
      });
    });
  });
  byId("result-view").hidden = rows.length === 0;
  issueList.replaceChildren(...issues.map((issue) => {
    const row = issue.row ?? issue.at?.[0];
    return regionButton(row ? `第 ${row} 行` : "整页", explainIssue(issue.reason),
      issue.box_xyxy ?? rows[row - 1]?.box_xyxy, true);
  }));
  issueSection.querySelector("h3").textContent = delivered ? "识别记录" : "待核区域";
  issueSection.hidden = issues.length === 0;
  if (delivered) byId("result-view").after(issueSection);
  else byId("result-view").before(issueSection);
  reviewSummary.hidden = delivered;
  if (!delivered) {
    reviewSummary.textContent = rows.some((row) => row.notation)
      ? "以下是识别草稿，尚未通过整谱交付检查。可点击记号定位原图。"
      : issues.length ? "未能生成可核对的简谱。请查看下方标出的区域。" : "未能生成可核对的简谱。";
  }
  viewToggle.hidden = !jptAvailable;
  jptText.textContent = jptAvailable ? reading.body_jpt : "";
  setJptView(false);
  copyButton.hidden = downloadButton.hidden = !jptAvailable;
  downloadScoreButton.hidden = !score || !rows.some((row) => row.notation);
  downloadScoreButton.textContent = delivered ? "下载乐谱 JSON ↓" : "下载草稿 JSON ↓";
  downloadButton.classList.toggle("primary", downloadScoreButton.hidden);
  downloadButton.classList.toggle("secondary", !downloadScoreButton.hidden);
  footer.hidden = downloadScoreButton.hidden && !jptAvailable;
}

async function readImage(loadFile, name) {
  if (operation) operation.abort();
  const current = new AbortController();
  operation = current;
  const { signal } = current;
  result = null;
  currentFile = trace = null;
  traceToggle.disabled = true;
  if (tracing) traceHint.textContent = "正在本机采集识别轨迹…";
  activeRegion = null;
  feedback.textContent = "";
  fileName.textContent = name;
  fileName.title = name;
  fileName.hidden = false;
  setPreview(null);
  showPlaceholder("正在识别谱图", "正在读取音符、小节与谱行。", "loading");
  try {
    const file = await loadFile(signal);
    if (operation !== current) return;
    if (file.size === 0) throw new Error("文件为空，请选择一张谱图。");
    if (file.size > maxFileSize) throw new Error("图片超过 15 MB，请缩小图片后重试。");
    currentFile = file;
    setPreview(file);
    const reading = await recognizeLocally(file, signal);
    if (operation !== current) return;
    trace = reading.trace;
    delete reading.trace;
    startTransposition(reading);
    showTrace();
  } catch (error) {
    if (operation !== current) return;
    const detail = error instanceof TypeError || error instanceof SyntaxError
      ? "加载失败，请检查网络后重试。"
      : error.message;
    showPlaceholder("暂时无法识别", detail, "error");
    if (tracing) traceHint.textContent = "未能采集本次轨迹，请重新上传。";
  } finally {
    if (operation === current) traceToggle.disabled = false;
  }
}

function upload(file) {
  if (file) void readImage(() => file, file.name);
}

byId("upload-button").addEventListener("click", () => fileInput.click());
byId("drop-button").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  upload(fileInput.files[0]);
  fileInput.value = "";
});
byId("sample-button").addEventListener("click", () => {
  void readImage(async (signal) => {
    const response = await fetch("autumn.png", { signal });
    if (!response.ok) throw new Error("样谱加载失败，请重试或上传谱图。");
    return response.blob();
  }, "Autumn in New York.png");
});

dropArea.addEventListener("dragenter", (event) => {
  if (!event.dataTransfer.types.includes("Files")) return;
  dragDepth += 1;
  dropArea.classList.add("is-dragging");
});
dropArea.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) dropArea.classList.remove("is-dragging");
});
document.addEventListener("dragover", (event) => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = dropArea.contains(event.target) ? "copy" : "none";
});
document.addEventListener("drop", (event) => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  dragDepth = 0;
  dropArea.classList.remove("is-dragging");
  if (dropArea.contains(event.target)) upload(event.dataTransfer.files[0]);
});

image.addEventListener("load", () => {
  if (!previewURL || !image.complete || !image.naturalWidth) return;
  viewport.hidden = false;
  byId("preview-empty").hidden = true;
  syncZoom();
  viewport.scrollTop = 0;
  viewport.scrollLeft = 0;
  paintRegion();
});
new ResizeObserver(syncZoom).observe(viewport);
zoomOut.addEventListener("click", () => changeZoom(Math.max(0.5, zoom - 0.25)));
zoomIn.addEventListener("click", () => changeZoom(Math.min(3, zoom + 0.25)));
zoomReset.addEventListener("click", () => changeZoom(1));
viewToggle.addEventListener("click", () => setJptView(jptText.hidden));

copyButton.addEventListener("click", async () => {
  const reading = result;
  if (!canExportJpt(reading)) return;
  try {
    await navigator.clipboard.writeText(reading.body_jpt);
    if (result === reading) feedback.textContent = "已复制";
  } catch {
    if (result !== reading) return;
    setJptView(true);
    const range = document.createRange();
    range.selectNodeContents(jptText);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    feedback.textContent = "请手动复制选中文本";
  }
});

function download(text, extension, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.textContent.replace(/\.(png|jpe?g)$/i, "") + (result?.suffix || "") + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

downloadButton.addEventListener("click", () => {
  if (canExportJpt(result)) download(result.body_jpt, ".jpt", "text/plain;charset=utf-8");
});
downloadScoreButton.addEventListener("click", () => {
  if (result?.score && result.score_status === "delivered") {
    download(JSON.stringify(result.score, null, 2) + "\n", ".jianpu.json", "application/json");
  } else if (result?.score) {
    const draft = {score_status: "review", score: result.score, issues: result.score_issues};
    download(JSON.stringify(draft, null, 2) + "\n", ".draft.json", "application/json");
  }
});

let engineWorker;

function recognizeLocally(file, signal) {
  return new Promise((resolve, reject) => {
    if (!engineWorker) {
      showPlaceholder("正在加载识别引擎", "首次加载需要下载 Python 和 OpenCV，请稍候。", "loading");
      engineWorker = new Worker("worker.js");
    }
    const worker = engineWorker;
    function stop() {
      worker.terminate();
      engineWorker = null;
    }
    function cancel() {
      stop();
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
    worker.onerror = () => {
      signal.removeEventListener("abort", cancel);
      stop();
      reject(new Error("识别引擎启动失败，请使用新版浏览器并检查网络。"));
    };
    worker.onmessage = ({ data }) => {
      if (data.ready) {
        showPlaceholder("正在识别谱图", "正在读取音符、小节与谱行。", "loading");
        return;
      }
      signal.removeEventListener("abort", cancel);
      if (data.fatal) stop();
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    worker.postMessage(file);
  });
}

const targetKey = byId("target-key");
const keepKey = byId("keep-key");
const moveKey = byId("move-key");
const displayKey = key => key.replace("b", "♭").replace("#", "♯");
let originalReading;
let steps = 0;

function startTransposition(reading) {
  const available = canExportJpt(reading) && !reading.score && reading.rows.every(r => r.notation);
  byId("transpose").hidden = !available;
  originalReading = available ? reading : null;
  if (!available) return showResult(reading);
  steps = 0;
  const unknown = !jptKeys.includes(reading.header.key);
  targetKey.hidden = unknown;
  keepKey.checked = true;
  moveKey.disabled = unknown;
  targetKey.replaceChildren(...jptKeys.map(key => new Option(displayKey(key), key)));
  showResult(transposeReading(reading, 0, true));
  updateControls();
}

function updateControls() {
  const keyIndex = jptKeys.indexOf(originalReading.header.key);
  targetKey.value = jptKeys[mod12(keyIndex + steps)];
  byId("step-value").textContent = (steps > 0 ? "+" : "") + steps + " 半音";
  byId("step-down").disabled = steps === -12;
  byId("step-up").disabled = steps === 12;
  byId("reset-key").disabled = !steps && keepKey.checked;
  const source = displayKey(originalReading.header.key);
  byId("score-key").textContent = steps && keyIndex >= 0 && targetKey.value !== originalReading.header.key
    ? source + " → " + displayKey(targetKey.value) : source;
  byId("transpose-hint").textContent = keyIndex < 0 ? "调号未知"
    : "按 1 = " + displayKey(result.header.key) + " 记谱";
}

function applySteps(next) {
  if (!originalReading || !result) return;
  steps = Math.max(-12, Math.min(12, next));
  result = transposeReading(originalReading, steps, keepKey.checked);
  if (steps) result.suffix = '-' + (steps > 0 ? 'up' : 'down') + Math.abs(steps) + (keepKey.checked ? '-fixed' : '');
  rowList.querySelectorAll(".notation").forEach((element, index) => {
    element.replaceWith(scorePreview(result.rows[index].notation));
  });
  jptText.textContent = result.body_jpt;
  feedback.textContent = "";
  updateControls();
}

targetKey.addEventListener("change", () => {
  const up = mod12(targetKey.selectedIndex - jptKeys.indexOf(originalReading.header.key));
  applySteps(up > 6 ? up - 12 : up);
});
byId("step-down").addEventListener("click", () => applySteps(steps - 1));
byId("step-up").addEventListener("click", () => applySteps(steps + 1));
byId("transpose").querySelector(".notation-mode").addEventListener("change", () => applySteps(steps));
byId("reset-key").addEventListener("click", () => {
  keepKey.checked = true;
  applySteps(0);
});
