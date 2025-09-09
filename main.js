import { app, BrowserWindow } from 'electron';
import { spawn } from 'child_process';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

// Ensure only one instance runs
const gotTheLock = app.requestSingleInstanceLock();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!gotTheLock) {
  app.quit();
} else {
  let serverProcess;

  function createWindow() {
    const win = new BrowserWindow({
      width: 1200,
      height: 800,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    });
    win.loadURL('http://localhost:5173');
  }

  // Wait for server to be ready before creating window
  function waitForServerAndCreateWindow(retries = 20, delay = 500) {
    const url = 'http://localhost:5173';
    let attempts = 0;
    function tryConnect() {
      http.get(url, res => {
        if (res.statusCode === 200) {
          createWindow();
        } else {
          retry();
        }
      }).on('error', retry);
    }
    function retry() {
      attempts++;
      if (attempts < retries) {
        setTimeout(tryConnect, delay);
      } else {
        createWindow(); // fallback
      }
    }
    tryConnect();
  }

  app.whenReady().then(() => {
    // Start Express server as a child process (only in main instance)
    if (!serverProcess) {
        console.log('Starting server process...');
      serverProcess = spawn(process.execPath, ['server.js'], {
        cwd: __dirname,
        stdio: 'inherit',
      });
      console.log('Server process started with PID:', serverProcess.pid);
    }
    waitForServerAndCreateWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
    if (serverProcess) {
      serverProcess.kill();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });

  app.on('second-instance', () => {
    // Focus the main window if a second instance is launched
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
}
