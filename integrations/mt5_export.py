"""Read-only quote export from the user's own configured MetaTrader 5 terminal.
No trade execution, credentials, or network requests are implemented here.
Only use quotes whose licence permits your intended display; this file never sets ORLINE transaction prices.
Reference: https://www.mql5.com/en/docs/python_metatrader5/mt5symbolinfotick_py
"""
import argparse, json, math, os, tempfile, time
from pathlib import Path

def positive(value):
    return isinstance(value, (int,float)) and math.isfinite(value) and value>0

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--symbol",required=True,help="Exact XAU/USD symbol at your broker, quoted USD per troy ounce")
    parser.add_argument("--output",required=True,type=Path)
    parser.add_argument("--terminal",default=None,help="Optional local terminal executable path")
    parser.add_argument("--confirm-usd-per-ounce",action="store_true",required=True,help="Confirm instrument units manually")
    args=parser.parse_args()
    try:
        import MetaTrader5 as mt5
    except ImportError:
        raise SystemExit("Install MetaTrader5 in a compatible Windows environment; exporter not connected.")
    ok=mt5.initialize(args.terminal) if args.terminal else mt5.initialize()
    if not ok: raise SystemExit("Terminal connection failed.")
    try:
        if not mt5.symbol_select(args.symbol, True): raise SystemExit("Symbol unavailable.")
        tick=mt5.symbol_info_tick(args.symbol)
        if tick is None or not positive(tick.bid) or not positive(tick.ask) or tick.ask<tick.bid:
            raise SystemExit("Quote invalid.")
        payload={"schema":"orline-xau-quote-v1","unit":"USD_PER_TROY_OUNCE","environment":"CONFIGURED_REFERENCE","source":"MT5 terminal (operator-confirmed USD/troy oz)","symbol":args.symbol,"bid":tick.bid,"ask":tick.ask,"timestampMs":int(tick.time_msc),"capturedAtMs":int(time.time()*1000)}
        args.output.parent.mkdir(parents=True,exist_ok=True)
        fd,tmp=tempfile.mkstemp(dir=args.output.parent,prefix=".orline-",suffix=".json")
        try:
            with os.fdopen(fd,"w",encoding="utf-8") as f:json.dump(payload,f,ensure_ascii=False)
            os.replace(tmp,args.output)
        finally:
            if os.path.exists(tmp):os.unlink(tmp)
        print("Read-only snapshot exported; no transaction price modified.")
    finally:
        mt5.shutdown()
if __name__=="__main__":main()
