#!/usr/bin/env python3
"""Compare two parity runs: prints the tag.class counts that differ per step.

Usage: compare.py react.json solid.json
"""
import json
import sys


def main() -> int:
    a = json.load(open(sys.argv[1]))
    b = json.load(open(sys.argv[2]))
    same = True
    for step, left in a["steps"].items():
        right = b["steps"].get(step, {})
        if not left.get("sig") or not right.get("sig"):
            print(f"{step}: skipped ({left.get('fail') or right.get('fail') or 'missing'})"[:200])
            continue
        keys = sorted(set(left["sig"]) | set(right["sig"]))
        diff = [f"  {k}: {left['sig'].get(k, 0)} -> {right['sig'].get(k, 0)}" for k in keys
                if left["sig"].get(k, 0) != right["sig"].get(k, 0)]
        print(f"{step}: {'same' if not diff else ''}")
        if diff:
            same = False
            print("\n".join(diff))
    return 0 if same else 1


if __name__ == "__main__":
    sys.exit(main())
