class AdaptiveDispatcher {
  constructor(mainWindow) {
    this.mainWindow = mainWindow
    this.mode = 'BASELINE'
    this.queue = []
    this.isProcessing = false
    this.droppedPackets = 0
  }

  setMode(newMode) {
    this.mode = newMode
    this.queue = []
    this.droppedPackets = 0
  }

  pushTelemetry(packet) {
    if (this.mode === 'BASELINE') {
      // FIFO: все накопичується в чергу, створюючи беклог
      this.queue.push({ type: 'TELEMETRY', data: packet })
      this.processQueue()
    } else {
      // ADAPTIVE: проріджування
      // Якщо в черзі вже лежить невичитаний пакет телеметрії — викидається старий
      const existingIdx = this.queue.findIndex(item => item.type === 'TELEMETRY')
      if (existingIdx !== -1) {
        this.droppedPackets++
        packet.droppedCount = this.droppedPackets
        this.queue[existingIdx] = { type: 'TELEMETRY', data: packet }
      } else {
        packet.droppedCount = this.droppedPackets
        this.queue.push({ type: 'TELEMETRY', data: packet })
      }
      this.processQueue()
    }
  }

  pushUserAction(payload, resolve) {
    const task = {
      type: 'USER_ACTION',
      payload,
      resolve,
      queuedAt: performance.now(),
      // Фіксація кількості пакетів в черзі в момент кліку
      queueLengthAtArrival: this.queue.length
    }

    if (this.mode === 'BASELINE') {
      // FIFO: стаємо в хвіст за всіма пакетами беклогу
      this.queue.push(task)
    } else {
      // ADAPTIVE: миттєве витіснення в голову черги
      this.queue.unshift(task)
    }

    this.processQueue()
  }

  processQueue() {
    if (this.isProcessing || this.queue.length === 0) return
    this.isProcessing = true

    const step = () => {
      if (this.queue.length === 0) {
        this.isProcessing = false
        return
      }

      const item = this.queue.shift()

      if (item.type === 'TELEMETRY') {
        if (this.mainWindow && !this.mainWindow.isDestroyed()) {
          this.mainWindow.webContents.send('telemetry-stream', item.data)
        }
        // Фізичний час на парсинг, рендеринг у DOM та IPC пересилку
        // При 1000 пак/с затримка 0.8 мс викликає накопичення беклогу в черзі
        setTimeout(step, 0.8)
      } else if (item.type === 'USER_ACTION') {
        item.resolve({
          status: 'ACK',
          action: item.payload.action,
          queueLength: item.queueLengthAtArrival,
          droppedCount: this.droppedPackets
        })
        setTimeout(step, 0)
      }
    }

    step()
  }
}

module.exports = AdaptiveDispatcher