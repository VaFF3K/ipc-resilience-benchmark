import sys
import time
import json
import random
import subprocess
import threading
from metrics import SystemMetrics

is_stress_active = False
target_rate = 2
stress_workers = []
current_rtt = 28.5

def set_cpu_stress(enable: bool):
    global stress_workers
    if enable and not stress_workers:
        # 4 процеси для завантаження ядер
        for _ in range(4):
            p = subprocess.Popen([sys.executable, "-c", "while True: pass"])
            stress_workers.append(p)
    elif not enable and stress_workers:
        for p in stress_workers:
            p.terminate()
            p.wait()
        stress_workers.clear()

def listen_stdin():
    global is_stress_active, target_rate
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            cmd = json.loads(line)
            if cmd.get("type") == "SET_STRESS":
                stress_flag = cmd.get("stress_cpu", False)
                target_rate = cmd.get("rate", 2)
                is_stress_active = stress_flag
                set_cpu_stress(stress_flag)
        except Exception:
            pass

def main():
    global current_rtt
    threading.Thread(target=listen_stdin, daemon=True).start()

    metrics = SystemMetrics()
    seq_id = 0

    try:
        while True:
            # Динамічний інтервал: 0.5 с для спокою (2 Гц), 0.02 с для стресу (1000 пак/с)
            tick_interval = 0.02 if is_stress_active else 0.5
            t_start = time.time()

            # Якщо стрес — відправка 20 шт за 20 мс (1000/с), якщо спокій — рівно 1 шт за 500 мс
            packets_to_send = int(target_rate * tick_interval) if is_stress_active else 1
            sys_snapshot = metrics.get_snapshot()

            buffer_lines = []
            for _ in range(max(1, packets_to_send)):
                seq_id += 1

                rtt_drift = random.uniform(-0.2, 0.2)
                current_rtt = max(20.0, min(current_rtt + rtt_drift, 38.0))
                smooth_rtt = round(current_rtt + random.uniform(-0.3, 0.3), 1)

                packet = {
                    "seq": seq_id,
                    "timestamp": time.time(),
                    "type": "TELEMETRY",
                    "priority": "LOW",
                    "payload": {
                        "rtt_ms": smooth_rtt,
                        "packet_loss": round(random.uniform(0.0, 0.5), 2),
                        "audio_level": round(random.uniform(0.1, 0.6), 2)
                    },
                    "sys": sys_snapshot
                }
                buffer_lines.append(json.dumps(packet))

            sys.stdout.write("\n".join(buffer_lines) + "\n")
            sys.stdout.flush()

            elapsed = time.time() - t_start
            sleep_time = tick_interval - elapsed
            if sleep_time > 0:
                time.sleep(sleep_time)

    except KeyboardInterrupt:
        set_cpu_stress(False)
        sys.exit(0)

if __name__ == "__main__":
    main()