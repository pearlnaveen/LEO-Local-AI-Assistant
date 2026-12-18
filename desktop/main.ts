import { app, BrowserWindow, globalShortcut, ipcMain, Tray, Menu, nativeImage, session } from "electron";
import * as path from "path";
import { spawn, ChildProcess } from "child_process";

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let backendProcess: ChildProcess | null = null;
let isDev = process.env.NODE_ENV === "development" || !app.isPackaged;

function startBackendServer() {
  console.log("Starting Leo FastAPI Python backend process...");
  const pythonCmd = process.platform === "win32" ? "python" : "python3";
  const backendScript = path.join(__dirname, "..", "backend", "main.py");

  const rootDir = path.join(__dirname, "..");
  backendProcess = spawn(pythonCmd, [backendScript], {
    cwd: rootDir,
    shell: true,
    stdio: "inherit",
    env: { ...process.env, PYTHONPATH: rootDir }
  });

  backendProcess.on("error", (err) => {
    console.error("Failed to start backend process:", err);
  });

  backendProcess.on("exit", (code, signal) => {
    console.log(`Backend process exited with code ${code} and signal ${signal}`);
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 600,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  });

  const devUrl = "http://localhost:5188?view=widget";
  const prodUrl = `file://${path.join(__dirname, "../dist-frontend/index.html")}?view=widget`;

  if (isDev) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadURL(prodUrl);
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function createTray() {
  // Create an inline empty 16x16 icon fallback if image file not found
  const icon = nativeImage.createFromNamedImage("NSActionTemplate", [16, 16]);
  tray = new Tray(icon);
  tray.setToolTip("Leo — Context-Aware Desktop AI Agent");

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Show Leo Widget (Ctrl+Space)",
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    {
      label: "Open Full Dashboard",
      click: () => {
        if (mainWindow) {
          mainWindow.setSize(1200, 800);
          mainWindow.center();
          if (isDev) {
            mainWindow.loadURL("http://localhost:5188?view=dashboard");
          } else {
            mainWindow.loadURL(`file://${path.join(__dirname, "../dist-frontend/index.html")}?view=dashboard`);
          }
          mainWindow.show();
        }
      }
    },
    { type: "separator" },
    {
      label: "Leo Status: Active",
      enabled: false
    },
    { type: "separator" },
    {
      label: "Quit Leo",
      click: () => {
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

app.whenReady().then(() => {
  // Allow microphone and audio capture in Electron
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media') {
      return callback(true);
    }
    callback(true);
  });
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    if (permission === 'media') {
      return true;
    }
    return true;
  });

  startBackendServer();
  createMainWindow();
  createTray();

  // Register Global Hotkey Ctrl+Space
  globalShortcut.register("CommandOrControl+Space", () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.webContents.send("hotkey-triggered", { action: "stop-speech" });
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send("hotkey-triggered", { action: "toggle" });
      }
    }
  });

  // Register Global Hotkey Ctrl+Shift+M (Toggle Mic Dictation)
  globalShortcut.register("CommandOrControl+Shift+M", () => {
    if (mainWindow) {
      mainWindow.webContents.send("hotkey-triggered", { action: "toggle-mic" });
    }
  });

  // Register Global Hotkey Ctrl+Shift+S (Stop Speech Synthesis)
  globalShortcut.register("CommandOrControl+Shift+S", () => {
    if (mainWindow) {
      mainWindow.webContents.send("hotkey-triggered", { action: "stop-speech" });
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

// IPC Event Handlers
ipcMain.on("toggle-widget-mode", (event, mode: "widget" | "dashboard") => {
  if (!mainWindow) return;
  if (mode === "widget") {
    mainWindow.setSize(420, 600);
    if (isDev) {
      mainWindow.loadURL("http://localhost:5188?view=widget");
    }
  } else {
    mainWindow.setSize(1200, 800);
    mainWindow.center();
    if (isDev) {
      mainWindow.loadURL("http://localhost:5188?view=dashboard");
    }
  }
});

ipcMain.on("set-always-on-top", (event, alwaysOnTop: boolean) => {
  if (mainWindow) {
    mainWindow.setAlwaysOnTop(alwaysOnTop);
  }
});

ipcMain.on("hide-window", () => {
  if (mainWindow) mainWindow.hide();
});

ipcMain.on("minimize-window", () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.on("close-window", () => {
  if (mainWindow) mainWindow.close();
});

ipcMain.handle("get-app-status", () => {
  return {
    version: app.getVersion(),
    backendPid: backendProcess?.pid || null
  };
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  if (backendProcess) {
    console.log("Terminating Python backend process...");
    backendProcess.kill();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
