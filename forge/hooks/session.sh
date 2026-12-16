#!/usr/bin/env bash
# Injects only dynamic project facts (cheap): locked decisions + last lessons. Silent when there are none.
f=""; [ -f LOCKS.md ] && f="LOCKS.md"
if [ -n "$f" ]; then echo "forge LOCKS (never change without asking):"; tail -n 30 "$f"; fi
if [ -f LESSONS.md ]; then echo "forge LESSONS (last 8):"; tail -n 8 LESSONS.md; fi
exit 0
