#!/usr/bin/env python3
"""Merge successful translation artifacts against current published originals.
Never replace current valid entries with stale runner snapshots.
"""
import json, pathlib, sys, os
from datetime import datetime, timezone
from translate_news import OUT, TARGETS, get_public_feed

def valid(entry, source):
    return isinstance(entry,dict) and all(
        isinstance(entry.get(k),str) and entry[k].strip() and
        entry.get("original_"+k)==source.get(k)
        for k in ("title","summary","body")
    ) and entry["body"].strip().casefold()!=source["body"].strip().casefold()

def read(path):
    if not path.exists(): return {}
    doc=json.loads(path.read_text("utf-8"))
    if not isinstance(doc,dict) or not isinstance(doc.get("stories"),dict):
        raise ValueError("Invalid bundle: "+str(path))
    return doc

def main():
    feed=get_public_feed()
    if not feed: raise RuntimeError("Empty feed, refusing to change archive")
    originals={s["id"]:s for s in feed}
    for path in sorted(pathlib.Path(sys.argv[1]).glob("*.json")):
        lang=path.stem
        if lang not in TARGETS: continue
        incoming=read(path)
        if incoming.get("language")!=lang: raise ValueError("Language mismatch")
        target=OUT/path.name
        current=read(target)
        if current and current.get("language")!=lang: raise ValueError("Current language mismatch")
        old=current.get("stories",{})
        entries={k:v for k,v in old.items() if k in originals}
        for key,value in incoming["stories"].items():
            if key in originals and valid(value,originals[key]) and not valid(entries.get(key),originals[key]):
                entries[key]=value
        if entries==old: continue
        doc={**incoming,**current,"language":lang,"source_language":"en",
             "updated_at":datetime.now(timezone.utc).isoformat(),"stories":entries}
        tmp=target.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(doc,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
        os.replace(tmp,target)
        print(lang,"saved",len(entries),"published entries",flush=True)
if __name__=="__main__": main()
