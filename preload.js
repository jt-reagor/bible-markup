// preload.js
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("esv", {
  getPassage: (q) => ipcRenderer.invoke("get-passage", q),
});
