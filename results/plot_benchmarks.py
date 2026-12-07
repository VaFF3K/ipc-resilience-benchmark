import os
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

sns.set_theme(style="whitegrid")
plt.rcParams.update({
    "font.family": "sans-serif",
    "font.sans-serif": ["DejaVu Sans", "Arial", "Segoe UI"],
    "axes.edgecolor": "#cccccc",
    "axes.linewidth": 0.8
})

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_PATH = os.path.join(BASE_DIR, "benchmark_log.csv")

def main():
    if not os.path.exists(CSV_PATH):
        print(f"[Помилка]: Файл {CSV_PATH} не знайдено. Спочатку проведіть кліки у вікні програми.")
        return

    df = pd.read_csv(CSV_PATH)
    if df.empty:
        print("[Помилка]: Файл логів порожній.")
        return

    # Формування сценаріїв
    df["Режим"] = df["mode"].map({
        "BASELINE": "Baseline (FIFO)",
        "ADAPTIVE": "Adaptive (Пріоритетна черга)"
    })
    df["Навантаження"] = df["stress_active"].map({
        0: "Штатний режим (2 пак/с)",
        1: "Пікове навантаження (1000 пак/с + CPU)"
    })

    # 1. Вивід зведеної статистики в термінал
    print("\n=== ЗВЕДЕНА СТАТИСТИКА ЗАТРИМКИ IPC (мс) ДЛЯ РОЗДІЛУ 3 ===")
    stats = df.groupby(["mode", "stress_active"])["latency_ms"].agg(
        Кількість_замірів="count",
        Середнє_мс="mean",
        Медіана_мс="median",
        Мін_мс="min",
        Макс_мс="max",
        Перцентиль_95=lambda x: x.quantile(0.95),
        Середня_черга=lambda x: df.loc[x.index, "queue_length"].mean()
    ).round(2)
    print(stats.to_string())
    print("==========================================================\n")

    # ГРАФІК 1: Порівняння затримки відгуку (Bar Chart з логарифмічною шкалою)
    plt.figure(figsize=(9, 5.5))
    ax1 = sns.barplot(
        data=df,
        x="Навантаження",
        y="latency_ms",
        hue="Режим",
        palette={"Baseline (FIFO)": "#e11d48", "Adaptive (Пріоритетна черга)": "#4f46e5"},
        errorbar=None
    )
    ax1.set_yscale("log")
    ax1.set_ylim(0.1, 50000)
    ax1.set_title("Порівняння затримки IPC-відгуку критичних команд (логарифмічна шкала)", fontsize=12, fontweight="bold", pad=12)
    ax1.set_xlabel("Режим функціонування системи", fontsize=11)
    ax1.set_ylabel("Затримка відгуку UI (мс, log scale)", fontsize=11)

    for container in ax1.containers:
        ax1.bar_label(container, fmt="%.2f мс", padding=5, fontsize=9.5, fontweight="bold")

    plt.tight_layout()
    fig1_path = os.path.join(BASE_DIR, "fig1_latency_comparison.png")
    plt.savefig(fig1_path, dpi=300)
    plt.close()

    # ГРАФІК 2: Динаміка затримки по послідовних вимірюваннях під час навантаження
    stress_df = df[df["stress_active"] == 1].copy()
    if not stress_df.empty:
        stress_df["Номер заміру"] = stress_df.groupby("mode").cumcount() + 1
        plt.figure(figsize=(9, 5))
        ax2 = sns.lineplot(
            data=stress_df,
            x="Номер заміру",
            y="latency_ms",
            hue="Режим",
            style="Режим",
            markers=True,
            dashes=False,
            linewidth=2.2,
            markersize=7,
            palette={"Baseline (FIFO)": "#e11d48", "Adaptive (Пріоритетна черга)": "#4f46e5"}
        )
        ax2.set_title("Динаміка затримки команд керування при перевантаженні IPC-каналу (1000 пак/с)", fontsize=12, fontweight="bold", pad=12)
        ax2.set_xlabel("Порядковий номер тестової дії (JOIN / MUTE / LEAVE)", fontsize=11)
        ax2.set_ylabel("Час відгуку (мс)", fontsize=11)
        plt.tight_layout()
        fig2_path = os.path.join(BASE_DIR, "fig2_stress_timeline.png")
        plt.savefig(fig2_path, dpi=300)
        plt.close()

    # ГРАФІК 3: Залежність затримки відгуку від розміру накопиченої черги (Queue Backlog)
    plt.figure(figsize=(8.5, 5))
    ax3 = sns.scatterplot(
        data=df,
        x="queue_length",
        y="latency_ms",
        hue="Режим",
        style="Навантаження",
        s=90,
        alpha=0.85,
        palette={"Baseline (FIFO)": "#e11d48", "Adaptive (Пріоритетна черга)": "#4f46e5"},
        zorder=3
    )
    ax3.annotate(
        "Adaptive (норма і стрес):\nчерга = 0, затримка < 1 мс",
        xy=(0, 0),
        xytext=(2400, 1200),
        fontsize=9.5,
        fontweight="medium",
        color="#312e81",
        bbox=dict(boxstyle="round,pad=0.4", facecolor="#eef2ff", edgecolor="#6366f1", lw=1),
        arrowprops=dict(arrowstyle="->", color="#4f46e5", lw=1.5, connectionstyle="arc3,rad=-0.15"),
        zorder=4
    )
    ax3.set_title("Вплив довжини черги повідомлень (Backlog) на затримку реакції інтерфейсу", fontsize=12, fontweight="bold", pad=12)
    ax3.set_xlabel("Кількість пакетів телеметрії у черзі на момент кліку (шт.)", fontsize=11)
    ax3.set_ylabel("Час відгуку команди (мс)", fontsize=11)
    plt.tight_layout()
    fig3_path = os.path.join(BASE_DIR, "fig3_queue_vs_latency.png")
    plt.savefig(fig3_path, dpi=300)
    plt.close()

    print(f"Графіки (300 DPI) успішно збережено в папці: {BASE_DIR}")

if __name__ == "__main__":
    main()