"use strict";

const base = "https://cdn.jsdelivr.net/pyodide/v0.29.3/full/";
let recognize;

async function loadEngine() {
  importScripts(base + "pyodide.js");
  const py = await loadPyodide({ indexURL: base });
  const response = await fetch("engine.zip");
  if (!response.ok) throw new Error("Missing engine.zip");
  py.unpackArchive(await response.arrayBuffer(), "zip");
  await py.loadPackage(["opencv-python", "pillow"]);
  return py.runPython("from engine import recognize\nrecognize");
}

self.onmessage = async ({ data: file }) => {
  try {
    recognize ??= await loadEngine();
    postMessage({ ready: true });
    postMessage(JSON.parse(recognize(new Uint8Array(await file.arrayBuffer()))));
  } catch (error) {
    console.error(error);
    postMessage({ fatal: true, error: recognize
      ? "识别失败，请尝试裁剪或缩小图片。"
      : "引擎加载失败，请检查网络和 jsDelivr 访问权限后重试。" });
  }
};
