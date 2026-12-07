import React, { useState, useEffect } from 'react'
import { Wifi, Cpu, Phone, PhoneOff, Mic, MicOff, Zap, Flame, ShieldCheck, Gauge } from 'lucide-react'

export default function App() {
  const [telemetry, setTelemetry] = useState(null)
  const [isConnected, setIsConnected] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [actionLatency, setActionLatency] = useState(null)
  const [lastAction, setLastAction] = useState(null)
  const [packetCount, setPacketCount] = useState(0)

  const [benchMode, setBenchMode] = useState('BASELINE') // 'BASELINE' або 'ADAPTIVE'
  const [isStressActive, setIsStressActive] = useState(false)
  const [droppedCount, setDroppedCount] = useState(0)

  useEffect(() => {
    if (!window.api) return

    const unsubscribe = window.api.onTelemetry((data) => {
      setTelemetry(data)
      setPacketCount((prev) => prev + 1)
      if (data.droppedCount !== undefined) {
        setDroppedCount(data.droppedCount)
      }
    })

    return () => {
      if (unsubscribe) unsubscribe()
    }
  }, [])

  const handleAction = async (actionName, stateSetter, currentState) => {
    const start = performance.now()
    if (window.api) {
      const ack = await window.api.sendCriticalAction(actionName)
      const end = performance.now()
      const measuredLatency = (end - start).toFixed(2)

      setActionLatency(measuredLatency)
      setLastAction(actionName)
      stateSetter(!currentState)

      // Запис у CSV для графіків
      await window.api.logBenchmark({
        mode: benchMode,
        stressActive: isStressActive,
        action: actionName,
        latencyMs: measuredLatency,
        queueLength: ack?.queueLength ?? 0,
        droppedPackets: ack?.droppedCount ?? droppedCount,
        cpuPercent: telemetry?.sys?.total_cpu_percent ?? 0,
        ramMb: telemetry?.electron_ram_mb ?? 0
      })
    }
  }

  const toggleBenchMode = async (mode) => {
    if (window.api) {
      await window.api.setBenchMode(mode)
      setBenchMode(mode)
      setDroppedCount(0)
    }
  }

  const toggleStress = async () => {
    const nextStress = !isStressActive
    if (window.api) {
      await window.api.setStressTest(nextStress)
      setIsStressActive(nextStress)
    }
  }

  return (
    <div className="flex flex-col h-screen p-6 bg-zinc-950 text-zinc-100 justify-between">
      {/* 1. Верхня панель: Статус та перемикач алгоритмів */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
        <div>
          <h1 className="text-lg font-semibold tracking-wide text-zinc-100">
            АРМ Оператора зв'язку та моніторингу
          </h1>
          <div className="flex items-center gap-2 mt-1 text-xs">
            <span className="text-zinc-400">Стан сесії:</span>
            <span className={`font-mono font-medium ${isConnected ? 'text-sky-400' : 'text-zinc-500'}`}>
              {isConnected ? 'CONNECTED' : 'IDLE'}
            </span>
          </div>
        </div>

        {/* Перемикач алгоритму FIFO vs Adaptive */}
        <div className="flex items-center gap-2 bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-xs">
          <button
            onClick={() => toggleBenchMode('BASELINE')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              benchMode === 'BASELINE'
                ? 'bg-zinc-800 text-emerald-400 font-medium shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Baseline (FIFO)
          </button>
          <button
            onClick={() => toggleBenchMode('ADAPTIVE')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              benchMode === 'ADAPTIVE'
                ? 'bg-indigo-600 text-white font-medium shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Adaptive (R&D)
          </button>
        </div>
      </div>

      {/* 2. Центральна зона: Метрики потоку та стан стресу */}
      <div className="grid grid-cols-2 gap-4 my-auto">
        <div className="p-4 rounded-xl bg-zinc-900/60 border border-white/5">
          <div className="flex items-center gap-2 text-zinc-400 text-xs mb-2">
            <Wifi className="w-4 h-4 text-sky-400" /> Мережевий RTT
          </div>
          <div className="text-2xl font-mono font-bold text-zinc-100">
            {isConnected && telemetry ? `${telemetry.payload.rtt_ms} ms` : '—'}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            Втрати: {isConnected && telemetry ? `${telemetry.payload.packet_loss}%` : '0%'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-zinc-900/60 border border-white/5">
          <div className="flex items-center gap-2 text-zinc-400 text-xs mb-2">
            <Cpu className="w-4 h-4 text-indigo-400" /> Завантаження CPU
          </div>
          <div className="text-2xl font-mono font-bold text-zinc-100">
            {telemetry ? `${telemetry.sys.total_cpu_percent}%` : '—'}
          </div>
          <div className="text-xs text-zinc-500 mt-1">
            Пам'ять клієнта: {telemetry?.electron_ram_mb ? `${telemetry.electron_ram_mb} MB` : '—'}
          </div>
        </div>
      </div>

      {/* Інформаційна плашка проріджування при навантаженні */}
      {benchMode === 'ADAPTIVE' && isStressActive && (
        <div className="flex items-center justify-between px-4 py-2 bg-indigo-950/40 border border-indigo-500/20 rounded-xl text-xs text-indigo-300">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-indigo-400 animate-spin" />
            <span>Адаптивне проріджування активне: блокування UI попереджено</span>
          </div>
          <span className="font-mono">Пропущено пакетів: {droppedCount}</span>
        </div>
      )}

      {/* 3. Нижня панель: Керування сесією виклику, стрес-тестом та замір затримки */}
      <div className="flex items-center justify-between p-4 rounded-2xl bg-zinc-900 border border-white/10">
        <div className="flex items-center gap-3">
          <button
            onClick={() => handleAction(isConnected ? 'LEAVE' : 'JOIN', setIsConnected, isConnected)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-medium text-sm transition-all ${
              isConnected
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {isConnected ? <PhoneOff className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
            {isConnected ? 'Leave Call' : 'Connect'}
          </button>

          <button
            onClick={() => handleAction(isMuted ? 'UNMUTE' : 'MUTE', setIsMuted, isMuted)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all ${
              isMuted ? 'bg-amber-600 text-white' : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
            }`}
          >
            {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {isMuted ? 'Muted' : 'Mute'}
          </button>

          {/* Тумблер стрес-тесту */}
          <button
            onClick={toggleStress}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all border ${
              isStressActive
                ? 'bg-rose-950/60 border-rose-500 text-rose-300 shadow-[0_0_15px_rgba(244,63,94,0.3)] animate-pulse'
                : 'bg-zinc-800/80 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Flame className="w-4 h-4" />
            {isStressActive ? 'Stress: 1000 pkt/s + CPU' : 'Stress: OFF'}
          </button>
        </div>

        {/* Вимірювання затримки */}
        <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-400">
          <Zap className="w-3.5 h-3.5 text-amber-400" />
          Відгук IPC ({lastAction || 'READY'}):
          <span className="text-zinc-100 font-bold ml-1">
            {actionLatency ? `${actionLatency} ms` : 'Очікування кліку...'}
          </span>
        </div>
      </div>
    </div>
  )
}