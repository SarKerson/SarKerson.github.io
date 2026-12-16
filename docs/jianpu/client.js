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
