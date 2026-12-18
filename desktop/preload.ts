import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  toggleWidgetMode: (mode: "widget" | "dashboard") => ipcRenderer.send("toggle-widget-mode", mode),
  setAlwaysOnTop: (alwaysOnTop: boolean) => ipcRenderer.send("set-always-on-top", alwaysOnTop),
  hideWindow: () => ipcRenderer.send("hide-window"),
  minimizeWindow: () => ipcRenderer.send("minimize-window"),
  closeWindow: () => ipcRenderer.send("close-window"),
  getAppStatus: () => ipcRenderer.invoke("get-app-status"),
  onHotkeyTriggered: (callback: (event: any, data: any) => void) => {
    ipcRenderer.on("hotkey-triggered", callback);
  }
});
