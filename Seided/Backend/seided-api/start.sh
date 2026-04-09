#!/bin/bash
set -e
cd "$(dirname "$0")"
export PYTHONPATH="$(pwd)"
exec /Library/Developer/CommandLineTools/usr/bin/python3 run.py
