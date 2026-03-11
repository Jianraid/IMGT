import React, { useState, useEffect, useRef } from "react";
import { 
  Camera, 
  Key, 
  Activity, 
  Trash2, 
  Plus, 
  QrCode, 
  LogOut, 
  Upload, 
  CheckCircle2, 
  AlertCircle,
  ChevronRight,
  Monitor,
  Smartphone,
  ShieldCheck,
  RefreshCw,
  X,
  Image as ImageIcon,
  Zap,
  ZapOff,
  Sun
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// --- Utilities ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface ApiKey {
  id: string;
  label: string;
  storage_path: string;
  created_at: number;
}

interface LogEntry {
  id: number;
  level: string;
  message: string;
  timestamp: number;
}

interface ServerStatus {
  status: string;
  uptime: number;
  db_size: number;
  platform: string;
  port: string;
  use_https: boolean;
  restart_schedule: {
    enabled: boolean;
    time: string;
    days: number[];
  };
}

// --- Components ---

const Button = ({ 
  children, 
  className, 
  variant = "primary", 
  ...props 
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "danger" | "ghost" }) => {
  const variants = {
    primary: "bg-emerald-600 hover:bg-emerald-500 text-white",
    danger: "bg-rose-600 hover:bg-rose-500 text-white",
    ghost: "bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
  };
  return (
    <button 
      className={cn(
        "px-4 py-2 rounded-lg font-medium transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2",
        variants[variant],
        className
      )} 
      {...props}
    >
      {children}
    </button>
  );
};

const Input = ({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input 
    className={cn(
      "bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all w-full",
      className
    )} 
    {...props} 
  />
);

const Card = ({ children, className, ...props }: { children: React.ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("glass rounded-2xl p-6", className)} {...props}>
    {children}
  </div>
);

const SettingsSection = ({ token, status, onRefresh }: { token: string; status: ServerStatus | null; onRefresh: () => void }) => {
  const [port, setPort] = useState(status?.port || "3000");
  const [useHttps, setUseHttps] = useState(status?.use_https ?? true);
  const [passwords, setPasswords] = useState({ old: "", new: "", confirm: "" });
  const [schedule, setSchedule] = useState(status?.restart_schedule || { enabled: false, time: "04:00", days: [] });
  const [loading, setLoading] = useState<string | null>(null);

  useEffect(() => {
    if (status) {
      setPort(status.port);
      setUseHttps(status.use_https);
      setSchedule(status.restart_schedule);
    }
  }, [status]);

  const handleUpdatePort = async () => {
    setLoading("port");
    const res = await fetch("/api/settings/port", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ port: parseInt(port) })
    });
    if (res.ok) {
      alert("連接埠已更新，請手動重啟服務以套用變更。");
      onRefresh();
    }
    setLoading(null);
  };

  const handleChangePassword = async () => {
    if (passwords.new !== passwords.confirm) return alert("新密碼不一致");
    setLoading("password");
    const res = await fetch("/api/settings/password", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ oldPassword: passwords.old, newPassword: passwords.new })
    });
    if (res.ok) {
      alert("密碼已更新");
      setPasswords({ old: "", new: "", confirm: "" });
    } else {
      const data = await res.json();
      alert(data.message || "更新失敗");
    }
    setLoading(null);
  };

  const handleUpdateSchedule = async (newSchedule: any) => {
    setLoading("schedule");
    const res = await fetch("/api/settings/restart-schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(newSchedule)
    });
    if (res.ok) {
      onRefresh();
    }
    setLoading(null);
  };

  const handleToggleHttps = async (enabled: boolean) => {
    setLoading("https");
    const res = await fetch("/api/settings/https", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ enabled })
    });
    if (res.ok) {
      alert("HTTPS 設定已更新，請重啟服務以套用變更。");
      onRefresh();
    }
    setLoading(null);
  };

  const days = ["日", "一", "二", "三", "四", "五", "六"];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mt-8">
      <Card>
        <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
          <Monitor className="w-5 h-5 text-emerald-500" />
          服務設定
        </h2>
        <div className="space-y-6">
          <div>
            <label className="text-sm text-zinc-500 mb-2 block">連接埠 (Port)</label>
            <div className="flex gap-2">
              <Input 
                type="number" 
                value={port} 
                onChange={e => setPort(e.target.value)} 
                placeholder="3000"
              />
              <Button onClick={handleUpdatePort} disabled={loading === "port"}>
                套用
              </Button>
            </div>
            <p className="text-xs text-zinc-600 mt-2">變更連接埠後需要重啟服務。預設為 3000。</p>
          </div>

          <div className="pt-4 border-t border-white/5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm block">強制使用 HTTPS</span>
                <p className="text-xs text-zinc-600 mt-1">開啟後將使用自我簽署憑證。手機端掃描後可直接使用相機。</p>
              </div>
              <button 
                onClick={() => {
                  const next = !useHttps;
                  setUseHttps(next);
                  handleToggleHttps(next);
                }}
                disabled={loading === "https"}
                className={cn(
                  "w-12 h-6 rounded-full transition-all relative",
                  useHttps ? "bg-emerald-600" : "bg-zinc-800",
                  loading === "https" && "opacity-50"
                )}
              >
                <div className={cn(
                  "w-4 h-4 bg-white rounded-full absolute top-1 transition-all",
                  useHttps ? "left-7" : "left-1"
                )} />
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-white/5">
            <label className="text-sm text-zinc-500 mb-4 block">定時重啟服務</label>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm">啟用自動重啟</span>
                <button 
                  onClick={() => {
                    const next = { ...schedule, enabled: !schedule.enabled };
                    setSchedule(next);
                    handleUpdateSchedule(next);
                  }}
                  className={cn(
                    "w-12 h-6 rounded-full transition-all relative",
                    schedule.enabled ? "bg-emerald-600" : "bg-zinc-800"
                  )}
                >
                  <div className={cn(
                    "w-4 h-4 bg-white rounded-full absolute top-1 transition-all",
                    schedule.enabled ? "left-7" : "left-1"
                  )} />
                </button>
              </div>
              
              <div className={cn("space-y-4 transition-all", !schedule.enabled && "opacity-50 pointer-events-none")}>
                <div className="flex items-center justify-between">
                  <span className="text-sm">重啟時間</span>
                  <input 
                    type="time" 
                    value={schedule.time}
                    onChange={e => {
                      const next = { ...schedule, time: e.target.value };
                      setSchedule(next);
                      handleUpdateSchedule(next);
                    }}
                    className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-sm focus:outline-none"
                  />
                </div>
                <div>
                  <span className="text-sm block mb-2">重啟日期</span>
                  <div className="flex gap-1">
                    {days.map((day, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          const newDays = schedule.days.includes(i) 
                            ? schedule.days.filter(d => d !== i)
                            : [...schedule.days, i];
                          const next = { ...schedule, days: newDays };
                          setSchedule(next);
                          handleUpdateSchedule(next);
                        }}
                        className={cn(
                          "w-8 h-8 rounded-lg text-xs font-medium transition-all",
                          schedule.days.includes(i) ? "bg-emerald-600 text-white" : "bg-zinc-800 text-zinc-500 hover:bg-zinc-700"
                        )}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          管理員密碼
        </h2>
        <div className="space-y-4">
          <div>
            <label className="text-sm text-zinc-500 mb-1 block">舊密碼</label>
            <Input 
              type="password" 
              value={passwords.old} 
              onChange={e => setPasswords({ ...passwords, old: e.target.value })} 
            />
          </div>
          <div>
            <label className="text-sm text-zinc-500 mb-1 block">新密碼</label>
            <Input 
              type="password" 
              value={passwords.new} 
              onChange={e => setPasswords({ ...passwords, new: e.target.value })} 
            />
          </div>
          <div>
            <label className="text-sm text-zinc-500 mb-1 block">確認新密碼</label>
            <Input 
              type="password" 
              value={passwords.confirm} 
              onChange={e => setPasswords({ ...passwords, confirm: e.target.value })} 
            />
          </div>
          <Button 
            className="w-full mt-4" 
            onClick={handleChangePassword} 
            disabled={loading === "password" || !passwords.old || !passwords.new}
          >
            更新密碼
          </Button>
        </div>
      </Card>

      <Card className="lg:col-span-2">
        <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-emerald-500" />
          桌面端應用 (Windows)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <p className="text-sm text-zinc-400 leading-relaxed">
              本專案已預先配置 Electron 支援，您可以將此 Web 應用打包成 Windows 桌面程式，支援系統托盤運行與開機自啟。
            </p>
            <div className="p-4 bg-zinc-900/50 rounded-xl border border-white/5 space-y-2">
              <p className="text-xs font-bold text-emerald-500 uppercase">打包步驟：</p>
              <ol className="text-xs text-zinc-500 list-decimal list-inside space-y-1">
                <li>將專案原始碼下載至本地環境</li>
                <li>確保已安裝 Node.js</li>
                <li>執行 <code className="text-zinc-300 bg-zinc-800 px-1 rounded">npm install</code></li>
                <li>將您的圖標放入 <code className="text-zinc-300 bg-zinc-800 px-1 rounded">assets/icon.ico</code></li>
                <li>執行 <code className="text-zinc-300 bg-zinc-800 px-1 rounded">npm run electron:build</code></li>
              </ol>
            </div>
          </div>
          <div className="space-y-4">
            <p className="text-xs font-bold text-zinc-500 uppercase">功能特性：</p>
            <ul className="text-xs text-zinc-400 space-y-2">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                縮小至系統托盤 (System Tray)
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                背景常駐服務運行
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                預設圖標路徑已配置於 <code className="text-zinc-500">electron-main.js</code>
              </li>
            </ul>
            <div className="pt-4">
              <Button variant="ghost" className="w-full text-xs" onClick={() => window.open('https://www.electronjs.org/docs/latest/tutorial/tutorial-prerequisites', '_blank')}>
                查看 Electron 文件
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};

// --- Main Views ---

const Login = ({ onLogin }: { onLogin: (token: string) => void }) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      if (res.ok) {
        const { token } = await res.json();
        onLogin(token);
      } else {
        setError("密碼錯誤");
      }
    } catch (err) {
      setError("連線失敗");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <Card className="text-center">
          <div className="w-16 h-16 bg-emerald-600/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <ShieldCheck className="w-8 h-8 text-emerald-500" />
          </div>
          <h1 className="text-2xl font-bold mb-2">ImageTran</h1>
          <p className="text-zinc-400 mb-8">請輸入管理員密碼 (預設: admin)</p>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input 
              type="password" 
              placeholder="密碼" 
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {error && <p className="text-rose-500 text-sm">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "登入中..." : "登入系統"}
            </Button>
          </form>
        </Card>
      </motion.div>
    </div>
  );
};

const AdminDashboard = ({ token, onLogout }: { token: string; onLogout: () => void }) => {
  const [activeTab, setActiveTab] = useState<"keys" | "status">("keys");
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [qrKey, setQrKey] = useState<{ id: string; dataUrl: string; url: string } | null>(null);
  const [newKey, setNewKey] = useState({ label: "", path: "" });

  const fetchKeys = async () => {
    try {
      const res = await fetch("/api/keys", { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setKeys(await res.json());
    } catch (err) {
      console.error("Failed to fetch keys", err);
    }
  };

  const fetchStatus = async () => {
    try {
      const res = await fetch("/api/status", { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        setStatus(await res.json());
      } else {
        console.error("Status fetch failed", res.status);
      }
      
      const logRes = await fetch("/api/logs", { headers: { Authorization: `Bearer ${token}` } });
      if (logRes.ok) setLogs(await logRes.json());
    } catch (err) {
      console.error("Fetch error", err);
    }
  };

  useEffect(() => {
    fetchKeys();
    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ label: newKey.label, storage_path: newKey.path })
    });
    if (res.ok) {
      setNewKey({ label: "", path: "" });
      fetchKeys();
    }
  };

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleDeleteKey = async (id: string) => {
    try {
      const res = await fetch(`/api/keys/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchKeys();
        setDeleteId(null);
      } else {
        const data = await res.json().catch(() => ({ message: "刪除失敗" }));
        alert(data.message || "刪除失敗");
      }
    } catch (err) {
      console.error("Delete key failed", err);
      alert("連線失敗，請稍後再試");
    }
  };

  const showQr = async (id: string) => {
    const res = await fetch(`/api/qr/${id}`);
    if (res.ok) {
      const data = await res.json();
      setQrKey({ id, dataUrl: data.qr_data_url, url: data.upload_url });
    }
  };

  return (
    <div className="min-h-screen p-4 md:p-8 max-w-6xl mx-auto">
      <header className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center">
            <ImageIcon className="text-white w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold">ImageTran Admin</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onLogout}>
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">登出</span>
          </Button>
        </div>
      </header>

      <div className="flex gap-2 mb-8 bg-zinc-900 p-1 rounded-xl w-fit">
        <button 
          onClick={() => setActiveTab("keys")}
          className={cn(
            "px-4 py-2 rounded-lg transition-all flex items-center gap-2",
            activeTab === "keys" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-300"
          )}
        >
          <Key className="w-4 h-4" />
          API Keys
        </button>
        <button 
          onClick={() => setActiveTab("status")}
          className={cn(
            "px-4 py-2 rounded-lg transition-all flex items-center gap-2",
            activeTab === "status" ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-300"
          )}
        >
          <Activity className="w-4 h-4" />
          伺服器狀態
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === "keys" ? (
          <motion.div 
            key="keys"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-8"
          >
            <div className="lg:col-span-1">
              <Card>
                <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                  <Plus className="w-5 h-5 text-emerald-500" />
                  建立新的 API Key
                </h2>
                <form onSubmit={handleCreateKey} className="space-y-4">
                  <div>
                    <label className="text-sm text-zinc-500 mb-1 block">標籤名稱</label>
                    <Input 
                      placeholder="例如：手機相機" 
                      value={newKey.label}
                      onChange={e => setNewKey({ ...newKey, label: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="text-sm text-zinc-500 mb-1 block">儲存路徑</label>
                    <Input 
                      placeholder="例如：./uploads/mobile" 
                      value={newKey.path}
                      onChange={e => setNewKey({ ...newKey, path: e.target.value })}
                      required
                    />
                  </div>
                  <Button type="submit" className="w-full">建立 Key</Button>
                </form>
              </Card>
            </div>

            <div className="lg:col-span-2 space-y-4">
              {keys.length === 0 ? (
                <div className="text-center py-12 glass rounded-2xl">
                  <Key className="w-12 h-12 text-zinc-700 mx-auto mb-4" />
                  <p className="text-zinc-500">尚未建立任何 API Key</p>
                </div>
              ) : (
                keys.map(k => (
                  <Card key={k.id} className="flex items-center justify-between group">
                    <div>
                      <h3 className="font-bold text-lg">{k.label}</h3>
                      <p className="text-sm text-zinc-500 font-mono">{k.id}</p>
                      <p className="text-xs text-zinc-600 mt-1">儲存於：{k.storage_path}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" onClick={() => showQr(k.id)}>
                        <QrCode className="w-4 h-4" />
                      </Button>
                      <Button variant="danger" onClick={() => setDeleteId(k.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div 
            key="status"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="space-y-8"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="flex items-center gap-4">
                <div className="w-12 h-12 bg-emerald-500/10 rounded-xl flex items-center justify-center">
                  <Activity className="text-emerald-500" />
                </div>
                <div>
                  <p className="text-sm text-zinc-500">運行狀態</p>
                  <p className={cn(
                    "text-xl font-bold capitalize",
                    status?.status === "running" ? "text-emerald-500" : "text-zinc-500"
                  )}>
                    {status?.status || "連線中..."}
                  </p>
                </div>
              </Card>
              <Card className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-500/10 rounded-xl flex items-center justify-center">
                  <Monitor className="text-blue-500" />
                </div>
                <div>
                  <p className="text-sm text-zinc-500">運行時間</p>
                  <p className="text-xl font-bold">{status ? Math.floor(status.uptime / 3600) : 0} 小時</p>
                </div>
              </Card>
              <Card className="flex items-center gap-4">
                <div className="w-12 h-12 bg-amber-500/10 rounded-xl flex items-center justify-center">
                  <Zap className="text-amber-500" />
                </div>
                <div>
                  <p className="text-sm text-zinc-500">資料庫大小</p>
                  <p className="text-xl font-bold">{status ? (status.db_size / 1024).toFixed(1) : 0} KB</p>
                </div>
              </Card>
            </div>

            <Card className="p-0 overflow-hidden">
              <div className="p-4 border-b border-white/5 flex items-center justify-between">
                <h2 className="font-bold">系統日誌</h2>
                <Button variant="ghost" className="h-8 w-8 p-0" onClick={fetchStatus}>
                  <RefreshCw className="w-4 h-4" />
                </Button>
              </div>
              <div className="h-64 overflow-y-auto font-mono text-xs p-4 space-y-1 bg-black/20">
                {logs.map(l => (
                  <div key={l.id} className="flex gap-4">
                    <span className="text-zinc-600">[{new Date(l.timestamp).toLocaleTimeString()}]</span>
                    <span className={cn(
                      l.level === "ERROR" ? "text-rose-500" : "text-emerald-500"
                    )}>{l.level}</span>
                    <span className="text-zinc-400">{l.message}</span>
                  </div>
                ))}
              </div>
            </Card>

            <SettingsSection token={token} status={status} onRefresh={fetchStatus} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* QR Modal */}
      <AnimatePresence>
        {qrKey && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-sm"
            >
              <Card className="text-center relative">
                <button 
                  onClick={() => setQrKey(null)}
                  className="absolute top-4 right-4 text-zinc-500 hover:text-white"
                >
                  <X className="w-6 h-6" />
                </button>
                <h3 className="text-xl font-bold mb-6">掃描上傳</h3>
                <div className="bg-white p-4 rounded-2xl inline-block mb-6">
                  <img src={qrKey.dataUrl} alt="QR Code" className="w-48 h-48" />
                </div>
                <p className="text-sm text-zinc-500 break-all mb-6">{qrKey.url}</p>
                <Button className="w-full" onClick={() => window.open(qrKey.url, "_blank")}>
                  開啟連結
                </Button>
              </Card>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteId && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="w-full max-w-sm"
            >
              <Card className="text-center">
                <div className="w-16 h-16 bg-rose-600/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
                  <AlertCircle className="w-8 h-8 text-rose-500" />
                </div>
                <h3 className="text-xl font-bold mb-2">確定要刪除嗎？</h3>
                <p className="text-zinc-400 mb-8">此動作將永久刪除此 API Key，相關的 QR Code 將會失效。</p>
                <div className="flex gap-3">
                  <Button variant="ghost" className="flex-1" onClick={() => setDeleteId(null)}>
                    取消
                  </Button>
                  <Button variant="danger" className="flex-1" onClick={() => handleDeleteKey(deleteId)}>
                    確定刪除
                  </Button>
                </div>
              </Card>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const MobileUploader = ({ apiKey }: { apiKey: string }) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [photos, setPhotos] = useState<{ id: number; blob: Blob; url: string; uploaded: boolean; progress: number }[]>([]);
  const [view, setView] = useState<"camera" | "gallery">("camera");
  const [isUploading, setIsUploading] = useState(false);
  const [hasCameraSupport, setHasCameraSupport] = useState<boolean | null>(null);
  const [flashMode, setFlashMode] = useState<"off" | "on" | "auto">("off");
  const [hasTorch, setHasTorch] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setHasCameraSupport(false);
      return;
    }

    try {
      const s = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: "environment", 
          width: { ideal: 3840, min: 1280 }, 
          height: { ideal: 2160, min: 720 } 
        },
        audio: false 
      });
      setStream(s);
      setHasCameraSupport(true);
      if (videoRef.current) videoRef.current.srcObject = s;

      // Check for torch capability
      const track = s.getVideoTracks()[0];
      const capabilities = (track as any).getCapabilities?.() || {};
      setHasTorch(!!capabilities.torch);
      
      // Apply initial flash mode if it was 'on'
      if (flashMode === "on" && capabilities.torch) {
        await track.applyConstraints({ advanced: [{ torch: true }] } as any);
      }

    } catch (err) {
      console.error("Camera access error:", err);
      setHasCameraSupport(false);
    }
  };

  const toggleFlash = async () => {
    const modes: ("off" | "on" | "auto")[] = ["off", "on", "auto"];
    const nextMode = modes[(modes.indexOf(flashMode) + 1) % modes.length];
    setFlashMode(nextMode);
    
    if (!stream) return;
    const track = stream.getVideoTracks()[0];
    if (!track) return;

    try {
      // torch is boolean in most browsers, so 'auto' will be off for now
      // but we keep the state for UI consistency
      await track.applyConstraints({
        advanced: [{ torch: nextMode === "on" }]
      } as any);
    } catch (err) {
      console.error("Flash error:", err);
    }
  };

  useEffect(() => {
    if (view === "camera") startCamera();
    return () => stream?.getTracks().forEach(t => t.stop());
  }, [view]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach((file: any) => {
      const url = URL.createObjectURL(file);
      setPhotos(prev => [{ id: Date.now() + Math.random(), blob: file, url, uploaded: false, progress: 0 }, ...prev]);
    });
    
    if (view === "camera") setView("gallery");
    // Reset input so same file can be selected again
    e.target.value = "";
  };

  const capture = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(videoRef.current, 0, 0);
    canvas.toBlob(blob => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        setPhotos(prev => [{ id: Date.now(), blob, url, uploaded: false, progress: 0 }, ...prev]);
        
        // Auto-download (Save to device)
        const link = document.createElement("a");
        link.href = url;
        link.download = `IMG_${new Date().getTime()}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    }, "image/jpeg", 1.0);
  };

  const uploadAll = async () => {
    setIsUploading(true);
    for (let i = 0; i < photos.length; i++) {
      if (photos[i].uploaded) continue;
      
      const photo = photos[i];
      
      await new Promise<void>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `/api/upload?key=${apiKey}`);
        
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const progress = Math.round((event.loaded / event.total) * 100);
            setPhotos(prev => prev.map(p => p.id === photo.id ? { ...p, progress } : p));
          }
        };
        
        xhr.onload = () => {
          if (xhr.status === 200) {
            setPhotos(prev => prev.map(p => p.id === photo.id ? { ...p, uploaded: true, progress: 100 } : p));
          }
          resolve();
        };
        
        xhr.onerror = () => {
          console.error("Upload failed");
          resolve();
        };
        
        const formData = new FormData();
        formData.append("file", photo.blob, `photo_${photo.id}.jpg`);
        xhr.send(formData);
      });
    }
    setIsUploading(false);
  };

  const handleDelete = (id: number) => {
    setPhotos(prev => prev.filter(p => p.id !== id));
    setConfirmDelete(null);
  };

  return (
    <div className="fixed inset-0 bg-black flex flex-col overflow-hidden">
      <input 
        type="file" 
        ref={cameraInputRef}
        className="hidden" 
        accept="image/*" 
        capture="environment"
        multiple
        onChange={handleFileSelect}
      />
      <input 
        type="file" 
        ref={galleryInputRef}
        className="hidden" 
        accept="image/*" 
        multiple
        onChange={handleFileSelect}
      />

      {view === "camera" ? (
        <div className="relative flex-1 flex flex-col overflow-hidden">
          {hasCameraSupport === false ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-6">
              <div className="w-20 h-20 bg-zinc-900 rounded-3xl flex items-center justify-center">
                <AlertCircle className="w-10 h-10 text-amber-500" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold text-white">瀏覽器安全性限制</h2>
                <p className="text-sm text-zinc-400">
                  由於您使用的是非加密連線 (HTTP)，瀏覽器禁用了即時相機預覽。
                </p>
                <p className="text-xs text-zinc-500">
                  您可以點擊下方按鈕直接使用系統相機拍照並上傳。
                </p>
              </div>
              <div className="w-full space-y-3">
                <Button onClick={() => cameraInputRef.current?.click()} className="w-full py-4 text-lg">
                  <Camera className="w-6 h-6" />
                  開啟系統相機
                </Button>
                <Button variant="ghost" onClick={() => galleryInputRef.current?.click()} className="w-full py-4 text-lg border border-zinc-800">
                  <ImageIcon className="w-6 h-6" />
                  從相簿選取
                </Button>
              </div>
              {photos.length > 0 && (
                <button 
                  onClick={() => setView("gallery")}
                  className="text-emerald-500 text-sm font-medium"
                >
                  查看已拍照片 ({photos.length})
                </button>
              )}
            </div>
          ) : (
            <>
              <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                className="w-full h-full object-cover"
              />
              
              {/* Top/Side Controls */}
              <div className="absolute inset-0 pointer-events-none">
                {/* Portrait Top Bar / Landscape Left Bar */}
                <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-center bg-gradient-to-b from-black/60 to-transparent pointer-events-auto landscape:right-auto landscape:bottom-0 landscape:w-24 landscape:flex-col landscape:bg-gradient-to-r landscape:from-black/80">
                  <div className="flex items-center gap-2 landscape:flex-col landscape:mt-4">
                    <div className="w-2 h-2 bg-rose-500 rounded-full animate-pulse" />
                    <span className="text-xs font-bold tracking-widest uppercase landscape:rotate-90 landscape:my-6">Live</span>
                  </div>
                  
                  <div className="flex items-center gap-4 landscape:flex-col landscape:mb-4">
                    {hasTorch && (
                      <button 
                        onClick={toggleFlash}
                        className="w-12 h-12 bg-white/10 backdrop-blur-md rounded-2xl flex flex-col items-center justify-center border border-white/20 active:scale-90 transition-transform"
                      >
                        {flashMode === "off" && <ZapOff className="w-5 h-5 text-zinc-500" />}
                        {flashMode === "on" && <Sun className="w-5 h-5 text-amber-400" />}
                        {flashMode === "auto" && <Zap className="w-5 h-5 text-emerald-400" />}
                        <span className="text-[8px] font-bold uppercase mt-0.5">
                          {flashMode === "off" ? "Off" : flashMode === "on" ? "Fill" : "Auto"}
                        </span>
                      </button>
                    )}
                    
                    <button 
                      onClick={() => setView("gallery")}
                      className="relative w-12 h-12 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20 active:scale-90 transition-transform"
                    >
                      <ImageIcon className="w-6 h-6 text-white" />
                      {photos.length > 0 && (
                        <span className="absolute -top-1 -right-1 w-5 h-5 bg-emerald-500 text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-black">
                          {photos.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>

                {/* Portrait Bottom / Landscape Right Capture Button */}
                <div className="absolute bottom-0 left-0 right-0 p-10 flex justify-center items-center bg-gradient-to-t from-black/60 to-transparent pointer-events-auto landscape:top-0 landscape:left-auto landscape:w-32 landscape:bg-gradient-to-l landscape:from-black/80">
                  <button 
                    onClick={capture}
                    className="w-20 h-20 rounded-full border-4 border-white flex items-center justify-center active:scale-75 transition-all shadow-2xl"
                  >
                    <div className="w-16 h-16 bg-white rounded-full" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col p-4 overflow-hidden">
          <header className="flex items-center justify-between mb-6">
            <button onClick={() => setView("camera")} className="flex items-center gap-2 text-zinc-400">
              <X className="w-6 h-6" />
              <span>返回</span>
            </button>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => cameraInputRef.current?.click()} className="px-3">
                <Camera className="w-4 h-4" />
                加拍
              </Button>
              <Button variant="ghost" onClick={() => galleryInputRef.current?.click()} className="px-3 border border-zinc-800">
                <ImageIcon className="w-4 h-4" />
                選取
              </Button>
              <Button 
                onClick={uploadAll} 
                className="bg-emerald-600 hover:bg-emerald-500"
                disabled={isUploading || photos.filter(p => !p.uploaded).length === 0}
              >
                <Upload className="w-4 h-4" />
                {isUploading ? "上傳中..." : "全部上傳"}
              </Button>
            </div>
          </header>

          <div className="grid grid-cols-3 gap-2 overflow-y-auto">
            {photos.map(p => (
              <div 
                key={p.id} 
                className="relative aspect-square rounded-lg overflow-hidden glass group cursor-pointer"
                onClick={() => !p.uploaded && setConfirmDelete(p.id)}
              >
                <img src={p.url} className="w-full h-full object-cover" />
                {p.uploaded ? (
                  <div className="absolute inset-0 bg-emerald-500/40 flex items-center justify-center">
                    <CheckCircle2 className="w-8 h-8 text-white" />
                  </div>
                ) : p.progress > 0 ? (
                  <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                    <div className="w-20 h-2 bg-zinc-700 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${p.progress}%` }} />
                    </div>
                  </div>
                ) : (
                  <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="bg-rose-500/80 p-1 rounded-md">
                      <Trash2 className="w-4 h-4 text-white" />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <AnimatePresence>
            {confirmDelete !== null && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                <motion.div 
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 w-full max-w-xs text-center"
                >
                  <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
                  <h3 className="text-lg font-bold mb-2">確認刪除?</h3>
                  <p className="text-sm text-zinc-500 mb-6">此動作無法復原。</p>
                  <div className="flex gap-3">
                    <Button 
                      variant="ghost" 
                      className="flex-1" 
                      onClick={() => setConfirmDelete(null)}
                    >
                      否
                    </Button>
                    <Button 
                      variant="danger" 
                      className="flex-1" 
                      onClick={() => handleDelete(confirmDelete)}
                    >
                      是
                    </Button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

const PublicQrView = ({ qrId }: { qrId: string }) => {
  const [qrData, setQrData] = useState<{ dataUrl: string; url: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchQr = async () => {
      try {
        const res = await fetch(`/api/qr/${qrId}`);
        if (res.ok) {
          const data = await res.json();
          setQrData({ dataUrl: data.qr_data_url, url: data.upload_url });
        }
      } catch (err) {
        console.error("Failed to fetch QR", err);
      } finally {
        setLoading(false);
      }
    };
    fetchQr();
  }, [qrId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-8 h-8 text-emerald-500 animate-spin" />
      </div>
    );
  }

  if (!qrData) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="text-center max-w-sm w-full">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">無效的 QR Code</h2>
          <p className="text-zinc-500">找不到對應的 API Key 或連線失敗。</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-zinc-950">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="w-full max-w-md"
      >
        <Card className="text-center">
          <div className="w-16 h-16 bg-emerald-600/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <QrCode className="w-8 h-8 text-emerald-500" />
          </div>
          <h1 className="text-2xl font-bold mb-2">掃描上傳圖片</h1>
          <p className="text-zinc-400 mb-8">請使用行動裝置掃描下方 QR Code 開始上傳</p>
          
          <div className="bg-white p-6 rounded-3xl inline-block mb-8 shadow-2xl shadow-emerald-500/10">
            <img src={qrData.dataUrl} alt="QR Code" className="w-64 h-64" />
          </div>

          <div className="space-y-4">
            <div className="p-4 bg-zinc-900/50 rounded-xl border border-white/5">
              <p className="text-xs text-zinc-500 uppercase tracking-widest mb-1">上傳網址</p>
              <p className="text-sm font-mono text-emerald-500 break-all">{qrData.url}</p>
            </div>
            <Button className="w-full" onClick={() => window.open(qrData.url, "_blank")}>
              直接在瀏覽器開啟
            </Button>
          </div>
        </Card>
      </motion.div>
    </div>
  );
};

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem("it_token"));
  const params = new URLSearchParams(window.location.search);
  const apiKey = params.get("key");
  const qrId = params.get("qr");

  // Idle timeout logic (10 minutes)
  useEffect(() => {
    if (!token) return;

    let timeoutId: NodeJS.Timeout;

    const resetTimer = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        handleLogout();
        alert("登入逾時，請重新登入。");
      }, 10 * 60 * 1000); // 10 minutes
    };

    // Initial timer
    resetTimer();

    // Activity listeners
    const events = ["mousedown", "mousemove", "keydown", "scroll", "touchstart"];
    events.forEach(event => window.addEventListener(event, resetTimer));

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      events.forEach(event => window.removeEventListener(event, resetTimer));
    };
  }, [token]);

  const handleLogin = (t: string) => {
    localStorage.setItem("it_token", t);
    setToken(t);
  };

  const handleLogout = () => {
    localStorage.removeItem("it_token");
    setToken(null);
  };

  if (apiKey) {
    return <MobileUploader apiKey={apiKey} />;
  }

  if (qrId) {
    return <PublicQrView qrId={qrId} />;
  }

  if (!token) {
    return <Login onLogin={handleLogin} />;
  }

  return <AdminDashboard token={token} onLogout={handleLogout} />;
}
