const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  onTelemetry: (callback) => {
    const handler = (_event, data) => callback(data)
    ipcRenderer.on('telemetry-stream', handler)
    return () => ipcRenderer.removeListener('telemetry-stream', handler)
  },

  sendCriticalAction: (actionName) => {
    return ipcRenderer.invoke('user-critical-action', {
      action: actionName,
      sentAt: performance.now()
    })
  },

  // Нові функції
  setBenchMode: (mode) => ipcRenderer.invoke('set-bench-mode', mode),
  setStressTest: (active) => ipcRenderer.invoke('set-stress-test', active),
  logBenchmark: (row) => ipcRenderer.invoke('log-benchmark-row', row)
})