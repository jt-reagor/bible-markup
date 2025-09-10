import { app, BrowserWindow, ipcMain } from 'electron';
import { spawn } from 'child_process';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import fetch from 'node-fetch';

import dotenv from "dotenv";
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure only one instance runs
const gotTheLock = app.requestSingleInstanceLock();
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
        preload: path.join(__dirname, 'preload.js'),
      },
    });

    // win.loadURL('http://localhost:5173');
    win.loadFile(path.join(__dirname, 'public', 'index.html'));
  }

  app.whenReady().then(() => createWindow());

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

  // Handle API requests from renderer
  const ESV_TOKEN = process.env.ESV_API_TOKEN;

  if (!ESV_TOKEN) {
    console.warn(
      "⚠️ Missing ESV_API_TOKEN in .env. Get one at https://api.esv.org/ and set ESV_API_TOKEN=your_token"
    );
  }

  ipcMain.handle("get-passage", async (event, q) => {
    try {
      if (!q) throw new Error("Missing q parameter");

      const params = new URLSearchParams({
        q,
        "include-passage-references": "true",
        "include-verse-numbers": "true",
        "include-first-verse-numbers": "true",
        "include-footnotes": "false",
        "include-headings": "false",
        "include-short-copyright": "false",
        "include-passage-horizontal-lines": "false",
        "include-selahs": "false",
        "indent-poetry": "true",
        "indent-poetry-lines": "2",
        "indent-declares": "false",
        "line-length": "0",
      });

      const resp = await fetch(
        `https://api.esv.org/v3/passage/text/?${params.toString()}`,
        {
          headers: { Authorization: `Token ${ESV_TOKEN}` },
        }
      );

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(text);
      }

      const data = await resp.json();
      return { success: true, data };
    } catch (err) {
      console.error("Error fetching passage:", err);
      return { success: false, error: err.message };
    }
  });
}
