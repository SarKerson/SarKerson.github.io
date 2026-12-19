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
