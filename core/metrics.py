import os
import time
import psutil

class SystemMetrics:
    def __init__(self):
        self.process = psutil.Process(os.getpid())
        psutil.cpu_percent(interval=None)
        self.last_check = 0.0
        self.cached_snapshot = {
            "total_cpu_percent": 0.0,
            "ram_used_gb": 0.0,
            "system_ram_percent": 0.0
        }

    def get_snapshot(self):
        now = time.time()
        # Зчитування реальних показників системи кожні 250 мс
        if now - self.last_check >= 0.25:
            self.last_check = now
            vmem = psutil.virtual_memory()
            self.cached_snapshot = {
                "total_cpu_percent": psutil.cpu_percent(interval=None),
                "ram_used_gb": round(vmem.used / (1024**3), 2),
                "system_ram_percent": vmem.percent
            }
        return self.cached_snapshot