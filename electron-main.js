import { app, BrowserWindow, Tray, Menu, nativeImage } from 'electron';
import fs from 'fs'; // 加入這一行
import { fork } from 'child_process'; // 加入這一行
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

// --- ESM 路徑處理 ---
// 在 ESM 中重新定義 __dirname，確保後續 path.join 能正確找到檔案
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);


let mainWindow;
let tray;
let serverProcess;

// 預設圖標路徑
const ICON_PATH = path.join(__dirname, 'assets', 'icon.ico');

function getAppConfig() {
  const userDataPath = app.getPath('userData');
  const configPath = path.join(userDataPath, 'config.json');
  
  // 預設設定
  const defaultConfig = {
    server_port: 3000,
    use_https: true,
    restart_schedule: {
      enabled: false,
      cron: "0 4 * * *" // 預設每天凌晨 4 點重啟
    }
  };

  if (!fs.existsSync(configPath)) {
    // 如果檔案不存在，則在 AppData 建立初始設定檔
    fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2));
    return defaultConfig;
  }

  // 讀取現有設定
  try {
    const data = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return defaultConfig;
  }
}

function startServer() {
  console.log("Looking for server at:", path.join(__dirname, 'server.js'));
  // 使用 fork 啟動編譯後的 server.js
  const config = getAppConfig();
  const userDataPath = app.getPath('userData'); // 取得 AppData 路徑
  const serverPath = path.join(__dirname, 'server.js');

  serverProcess = fork(serverPath, [], {
    env: {
       ...process.env,
       SERVER_PORT: config.server_port,
       USE_HTTPS: config.use_https,
       RESTART_CONFIG: JSON.stringify(config.restart_schedule),
       NODE_ENV: 'production',
       USER_DATA_PATH: userDataPath
      },
    stdio: 'pipe' // 確保能看到日誌
  });

  // 視窗載入時也使用相同的埠號
    const protocol = config.use_https ? 'https' : 'http';
    mainWindow.loadURL(`${protocol}://127.0.0.1:${config.server_port}`);

  serverProcess.stdout.on('data', (data) => {
    console.log(`Server Output: ${data}`); // 印出一般訊息
  });

  serverProcess.stderr.on('data', (data) => {
    console.error(`Server Error: ${data}`); // 印出報錯訊息
  });
}

function createTray() {
  const icon = nativeImage.createFromPath(ICON_PATH);
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  
  const contextMenu = Menu.buildFromTemplate([
    { label: '顯示主視窗', click: () => mainWindow.show() },
    { label: '重啟服務', click: () => {
        if (serverProcess) serverProcess.kill();
        startServer();
    }},
    { type: 'separator' },
    { label: '退出應用', click: () => {
        app.isQuiting = true;
        app.quit();
    }}
  ]);

  tray.setToolTip('ImageTran 圖片傳輸服務');
  tray.setContextMenu(contextMenu);

  tray.on('double-click', () => {
    mainWindow.show();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: ICON_PATH,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  // 載入本地服務網址
  mainWindow.loadURL('https://127.0.0.1:3000');

  // 開啟開發者工具
  //mainWindow.webContents.openDevTools();

  mainWindow.on('close', (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      mainWindow.hide();
    }
    return false;
  });
}

function updateAppConfig(newConfig) {
  const userDataPath = app.getPath('userData');
  const configPath = path.join(userDataPath, 'config.json');
  
  try {
    // 讀取舊設定並合併新設定
    const currentConfig = getAppConfig();
    const updated = { ...currentConfig, ...newConfig };
    
    // 寫入檔案
    fs.writeFileSync(configPath, JSON.stringify(updated, null, 2));
    console.log("Config updated successfully!");
    return true;
  } catch (e) {
    console.error("Failed to update config:", e);
    return false;
  }
}

app.on('certificate-error', (event, webContents, url, error, certificate, callback) => {
  // 為了安全，我們只針對本地端(127.0.0.1 或 localhost)放行
  if (url.startsWith('https://127.0.0.1') || url.startsWith('https://localhost')) {
    // 阻止預設的「不安全」警告頁面
    event.preventDefault();
    // 告訴 Electron：沒關係，這個人我認識，信任他！
    callback(true);
  } else {
    // 其他網站的憑證錯誤依然保持攔截，保護使用者安全
    callback(false);
  }
});

// --- 應用程式運行流程 ---
app.whenReady().then(() => {
  createWindow();
  startServer();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // Windows 下讓它繼續在後台運行
  }
});

app.on('before-quit', () => {
  if (serverProcess) serverProcess.kill();
});