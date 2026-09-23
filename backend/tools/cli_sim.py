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
from cli import format_local_path

# Structural signature matching the command scaffold system in cli.py
cli = typer.Typer(help="🎰 Synthetic network traffic generator engine.")
console = Console()

class LogStyle(str, Enum):
    VPC = "vpc"             # Cloud space-separated format
    W3C = "w3c"             # Standard web proxy CSV format
    CLF = "clf"             # Apache/Nginx standard format
    SYSLOG = "syslog"       # RFC 5424 infrastructure format
    SIEM = "siem"           # Structured JSON for SIEM format
    HDFS = "hdfs"           # Hadoop Distributed File System format

# Expanded realistic asset pools to maximize benign entropy
IP_POOL = [f"192.168.1.{i}" for i in range(10, 250)] + [f"10.0.0.{i}" for i in range(5, 150)]
EXT_IP_POOL = [
    "8.8.8.8", "1.1.1.1", "93.184.216.34", "203.0.113.50", "198.51.100.42",
    "142.250.190.46", "34.120.121.22", "52.204.91.13", "13.224.2.11", "185.199.108.153"
]
DOMAINS = [
    "/index.html", "/assets/main.css", "/assets/bundle.js", "/api/v1/login", 
    "/api/v3/metrics", "/download/patch.exe", "/favicon.ico", "/images/logo.png",
    "/api/v2/user/profile", "/docs/index.html", "/static/fonts/roboto.woff2"
]
USERS = ["msmith", "jdoe", "alink", "rkumar", "anon_guest", "bwilson", "tlee", "kgarcia"]
HOSTNAMES = ["edge-router-01", "core-switch-02", "srv-prod-web01", "srv-prod-db01", "fw-gateway-hq"]

# Isolated data pools for structural HDFS simulation integrity
HDFS_IPS = [f"10.250.{random.randint(10,19)}.{random.randint(2,254)}" for _ in range(20)]
HDFS_BLOCK_IDS = [f"blk_-{random.randint(1000000000000000000, 9999999999999999999)}" for _ in range(10)]

def generate_row(style: LogStyle) -> str:
    """
    Generates a high-entropy string row representing standard network traffic.
    Maintains extreme structural validity for normal, non-anomalous system events.
    """
    now_ts = int(time.time())
    src_ip = random.choice(IP_POOL)
    dst_ip = random.choice(EXT_IP_POOL)
    user = random.choice(USERS)
    uri = random.choice(DOMAINS)
    
    # Randomize regular enterprise networking ports
    sport = random.randint(32768, 61000)
    dport = random.choice([80, 443, 22, 53, 445, 3389, 8080])
    
    if style == LogStyle.VPC:
        # Standard cloud VPC protocol routing rules (TCP=6, UDP=17)
        proto = 17 if dport == 53 else 6
        packets = random.randint(5, 350)
        bytes_sent = packets * random.randint(64, 1420)
        # Normal operations always result in an ACCEPT state under regular rules
        return f"2 123456789012 eni-0a1b2c3d {src_ip} {dst_ip} {sport} {dport} {proto} {packets} {bytes_sent} {now_ts} {now_ts+random.randint(1,15)} ACCEPT OK"

    elif style == LogStyle.W3C:
        # Convert to standard space-separated syntax representation
        date_str = time.strftime("%Y-%m-%d")
        time_str = time.strftime("%H:%M:%S")
        status = random.choice([200, 200, 200, 204, 301, 304, 404])
        bytes_sent = random.randint(120, 154000)
        method = random.choice(["GET", "GET", "GET", "POST", "PUT"])
        return f"{date_str} {time_str} {src_ip} {user} {dst_ip} {dport} {method} {uri} {status} {bytes_sent}"

    elif style == LogStyle.CLF:
        # Common Log Format (CLF) space delimited syntax layout mapping
        clf_time = time.strftime("%d/%b/%Y:%H:%M:%S +0000", time.gmtime())
        status = random.choice([200, 200, 301, 304, 404])
        bytes_sent = random.randint(45, 82000)
        method = random.choice(["GET", "GET", "POST"])
        return f'{src_ip} - - [{clf_time}] "{method} {uri} HTTP/1.1" {status} {bytes_sent}'

    elif style == LogStyle.SYSLOG:
        # Massive entropy boost via multi-process OS event text simulations
        syslog_time = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime())
        proc_id = random.randint(100, 9999)
        pri = random.choice([13, 29, 30, 85, 86])
        hostname = random.choice(HOSTNAMES)
        app = random.choice(["sshd", "kernel", "sudo", "systemd", "dhcpd", "crond"])
        
        # Map realistic, benign enterprise operation events
        normal_os_events = {
            "sshd": f"Connection closed by authenticating user {user} {src_ip} port {sport} [preauth]",
            "kernel": f"bpf: Simple network filter engine attached to device eth0 successfully",
            "sudo": f"{user} : TTY=pts/0 ; PWD=/home/{user} ; USER=root ; COMMAND=/usr/bin/systemctl status nginx",
            "systemd": "Time has been successfully synchronized with the global NTP pool network server.",
            "dhcpd": f"DHCPACK on 10.0.0.45 to 00:a0:c9:14:c8:29 via internal interface link",
            "crond": f"pam_unix(cron:session): session opened for user root by (uid=0)"
        }
        return f"<{pri}>1 {syslog_time} {hostname} {app} {proc_id} EVNT_{random.randint(1000,9999)} - {normal_os_events[app]}"

    elif style == LogStyle.SIEM:
        # Protocol layer details are bound directly to port selections for high realism
        transport_type = "udp" if dport in [53] else "tcp"
        payload = {
            "@timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "source": {"ip": src_ip, "port": sport},
            "destination": {"ip": dst_ip, "port": dport},
            "network": {"transport": transport_type, "bytes": random.randint(40, 2048000)},
            "user": {"name": user},
            "event": {"dataset": "firewall.log", "outcome": "success"}
        }
        return json.dumps(payload)

    elif style == LogStyle.HDFS:
        # Replicating classic HDFS dataset Log4j space-separated topologies
        date_hdfs = time.strftime("%y%m%d")
        time_hdfs = time.strftime("%H%M%S")
        thread_id = random.randint(10, 199)
        block_id = random.choice(HDFS_BLOCK_IDS)
        h_ip1 = random.choice(HDFS_IPS)
        h_ip2 = random.choice(HDFS_IPS)
        
        # Simulate stateful variant distribution patterns found across DataNodes
        sub_component = random.choice(["dfs.DataNode$DataXceiver", "dfs.FSNamesystem", "dfs.DataNode$PacketResponder"])
        
        if sub_component == "dfs.DataNode$DataXceiver":
            msg = f"Receiving block {block_id} src: /{h_ip1}:{random.randint(30000,65000)} dest: /{h_ip2}:50010"
        elif sub_component == "dfs.FSNamesystem":
            msg = f"BLOCK* NameSystem.allocateBlock: /mnt/hadoop/mapred/system/job_200811092030_0001/job.jar. {block_id}"
        else:
            msg = f"Received block {block_id} of size {random.randint(1000, 120000)} from /{h_ip1}"
            
        return f"{date_hdfs} {time_hdfs} {thread_id} INFO {sub_component}: {msg}"

def stream_logs(style: LogStyle, count: int) -> Generator[str, None, None]:
    """
    Python Generator yielding single logs one-by-one.
    Ensures low-end hardware can generate 10,000,000 logs using minimal RAM.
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

    with open(output, "w", encoding="utf-8", newline="") as f:
        # The JSON, CLF, Syslog, and HDFS structures do not use a tabular text header row in raw logs
        if style == LogStyle.W3C:
            f.write("date time client_ip username server_ip port method uri status bytes\n")
        elif style == LogStyle.VPC:
            f.write("version account_id interface_id src_addr dst_addr src_port dst_port protocol packets bytes start_time end_time action log_status\n")

        with Progress(SpinnerColumn(), TextColumn("[progress.description]{task.description}"), transient=True) as progress:
            task = progress.add_task(description="Generating records...", total=count)
            for row in stream_logs(style, count):
                f.write(row + "\n")
                progress.advance(task)

    console.print(f"[bold green]✨ Success![/] Output file rendered at: [yellow]{format_local_path(output)}[/]")
