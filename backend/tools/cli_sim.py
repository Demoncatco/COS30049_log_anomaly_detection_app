import csv
import json
import random
import time
from enum import Enum
from pathlib import Path
from typing import Generator
import typer
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="🎰 Synthetic network traffic generator engine.")
console = Console()

class LogStyle(str, Enum):
    VPC = "vpc"
    W3C = "w3c"

# Static realistic pool constants to avoid high-overhead dynamic dependencies
IP_POOL = [f"192.168.1.{i}" for i in range(10, 250)] + [f"10.0.0.{i}" for i in range(5, 50)]
EXT_IP_POOL = ["8.8.8.8", "1.1.1.1", "93.184.216.34", "203.0.113.50", "198.51.100.42"]
DOMAINS = ["/api/v1/login", "/index.html", "/assets/main.css", "/api/v3/metrics", "/download/patch.exe"]
USERS = ["msmith", "jdoe", "alink", "rkumar", "anon_guest"]

def generate_row(style: LogStyle) -> str:
    """
    Generates a single structured string row representing network traffic.
    Keeps memory footprints low by processing strings step-by-step.
    """
    now_ts = int(time.time())
    src_ip = random.choice(IP_POOL)
    dst_ip = random.choice(EXT_IP_POOL)
    
    if style == LogStyle.VPC:
        # Standard cloud VPC structure: version, account, eni, src, dst, sport, dport, proto, pkts, bytes, start, end, action, status
        sport = random.randint(32768, 61000)
        dport = random.choice([80, 443, 22, 53])
        proto = 6 if dport != 53 else 17 # TCP vs UDP
        packets = random.randint(1, 150)
        bytes_sent = packets * random.randint(40, 1460)
        action = "ACCEPT" if dport in [80, 443, 53] else random.choice(["ACCEPT", "REJECT"])
        return f"2 123456789012 eni-0a1b2c3d {src_ip} {dst_ip} {sport} {dport} {proto} {packets} {bytes_sent} {now_ts} {now_ts+10} {action} OK"

    elif style == LogStyle.W3C:
        # Standard web proxy CSV structure: date time c-ip cs-username s-ip s-port cs-method cs-uri-stem sc-status sc-bytes
        date_str = time.strftime("%Y-%m-%d")
        time_str = time.strftime("%H:%M:%S")
        user = random.choice(USERS)
        uri = random.choice(DOMAINS)
        status = random.choice([200, 200, 200, 304, 401, 404])
        bytes_sent = random.randint(250, 500000)
        return f"{date_str},{time_str},{src_ip},{user},{dst_ip},8080,GET,{uri},{status},{bytes_sent}"

def stream_logs(style: LogStyle, count: int) -> Generator[str, None, None]:
    """
    Python Generator yielding single logs one-by-one.
    Ensures low-end hardware can generate 10,000,000 logs using virtually zero RAM.
    """
    for _ in range(count):
        yield generate_row(style)

@cli.command("generate")
def generate(
    style: LogStyle = typer.Option(LogStyle.VPC, "--style", "-s", help="The formatting template style."),
    count: int = typer.Option(1000, "--count", "-c", help="Number of record rows to simulate."),
    output: Path = typer.Option(Path("simulated_traffic.csv"), "--output", "-o", help="Target output file trajectory.")
):
    """
    Generate bulk synthetic network datasets for machine learning / parsing targets.
    """
    console.print(f"[bold green]🚀 Initializing simulation...[/] Style: [cyan]{style.value}[/], Records: [cyan]{count}[/]")

    # Open standard buffer stream (writes incrementally to file rather than stuffing RAM)
    with open(output, "w", encoding="utf-8", newline="") as f:
        # Pre-append header definition if output target is specifically a CSV style
        if style == LogStyle.W3C:
            f.write("date,time,client_ip,username,server_ip,port,method,uri,status,bytes\n")
        else:
            f.write("version account_id interface_id src_addr dst_addr src_port dst_port protocol packets bytes start_time end_time action log_status\n")

        # Hardware friendly UI progress loop
        with Progress(
            SpinnerColumn(),
            TextColumn("[progress.description]{task.description}"),
            transient=True
        ) as progress:
            task = progress.add_task(description="Generating records...", total=count)
            
            for row in stream_logs(style, count):
                f.write(row + "\n")
                progress.advance(task)

    console.print(f"[bold green]✨ Success![/] Output file rendered securely at: [yellow]{output.resolve()}[/]")
