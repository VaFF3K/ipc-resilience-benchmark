const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const { spawn } = require('child_process')
const fs = require('fs')
const AdaptiveDispatcher = require('./dispatcher')

let mainWindow = null
let pythonProcess = null
let dispatcher = null

function getPythonPath() {
  const venvPython = path.resolve(__dirname, '../../../core/venv/Scripts/python.exe')
  if (fs.existsSync(venvPython)) {
    return venvPython
  }
  return 'python'
}

function startPythonCore() {
  const pythonExecutable = getPythonPath()
  const scriptPath = path.resolve(__dirname, '../../../core/generator.py')

  // Дозвіл 'pipe' для stdin, щоб відправляти команди назад у Python
  pythonProcess = spawn(pythonExecutable, [scriptPath], {
    stdio: ['pipe', 'pipe', 'pipe']
  })

  let buffer = ''
  pythonProcess.stdout.on('data', (chunk) => {
    buffer += chunk.toString()
    const lines = buffer.split('\n')
    buffer = lines.pop()

    for (const line of lines) {
      if (!line.trim()) continue
      try {
        const parsed = JSON.parse(line)
        parsed.electron_ram_mb = getElectronMemoryMB()
        if (dispatcher) {
          dispatcher.pushTelemetry(parsed)
        }
      } catch (err) {
        console.error('JSON parse error:', err.message)
      }
    }
  })

  pythonProcess.stderr.on('data', (data) => {
    console.error(`[Python Core Error]: ${data}`)
  })
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1020,
    height: 700,
    minWidth: 850,
    minHeight: 550,
    backgroundColor: '#09090b',
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  dispatcher = new AdaptiveDispatcher(mainWindow)
  mainWindow.loadURL('http://localhost:5173')
}

// 1. Обробка критичних кліків (Mute / Join / Leave)
ipcMain.handle('user-critical-action', async (_event, payload) => {
  return new Promise((resolve) => {
    if (dispatcher) {
      dispatcher.pushUserAction(payload, resolve)
    } else {
      resolve({ status: 'ACK', action: payload.action })
    }
  })
})

// 2. Зміна алгоритму обробки (Baseline FIFO vs Adaptive)
ipcMain.handle('set-bench-mode', (_event, mode) => {
  if (dispatcher) {
    dispatcher.setMode(mode)
  }
  return { currentMode: mode }
})

// 3. Тумблер стрес-тесту (відправляє команду в Python через stdin)
ipcMain.handle('set-stress-test', (_event, isStressActive) => {
  if (pythonProcess && pythonProcess.stdin.writable) {
    const cmd = {
      type: 'SET_STRESS',
      stress_cpu: isStressActive,
      rate: isStressActive ? 1000 : 2 // 1000 пак/с проти 2 пак/с
    }
    pythonProcess.stdin.write(JSON.stringify(cmd) + '\n')
  }
  return { stressActive: isStressActive }
})

// Функція для підрахунку пам'яті ВСІХ процесів Electron у МБ
function getElectronMemoryMB() {
  const metrics = app.getAppMetrics()
  const totalKB = metrics.reduce((sum, proc) => {
    const privateMem = proc.memory.privateBytes || proc.memory.workingSetSize
    return sum + privateMem
  }, 0)
  return (totalKB / 1024).toFixed(1)
}

// Автоматичне збереження замірів у results/benchmark_log.csv
ipcMain.handle('log-benchmark-row', async (_event, row) => {
  try {
    const resultsDir = path.resolve(__dirname, '../../../results')
    if (!fs.existsSync(resultsDir)) {
      fs.mkdirSync(resultsDir, { recursive: true })
    }

    const csvPath = path.join(resultsDir, 'benchmark_log.csv')
    const headers = 'timestamp,mode,stress_active,packet_rate,action,latency_ms,queue_length,dropped_packets,cpu_percent,ram_mb\n'

    if (!fs.existsSync(csvPath)) {
      fs.writeFileSync(csvPath, headers, 'utf-8')
    }

    const line = [
      new Date().toISOString(),
      row.mode,
      row.stressActive ? 1 : 0,
      row.stressActive ? 1000 : 2,
      row.action,
      row.latencyMs,
      row.queueLength,
      row.droppedPackets,
      row.cpuPercent,
      row.ramMb
    ].join(',') + '\n'

    fs.appendFileSync(csvPath, line, 'utf-8')
    return { saved: true }
  } catch (err) {
    console.error('CSV Log Error:', err.message)
    return { saved: false }
  }
})

app.whenReady().then(() => {
  createWindow()
  startPythonCore()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (pythonProcess) pythonProcess.kill()
  if (process.platform !== 'darwin') app.quit()
})