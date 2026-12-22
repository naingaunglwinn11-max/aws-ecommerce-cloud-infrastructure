"""Targeted local checks. Never print matched credential values."""
from pathlib import Path
from urllib.parse import urlsplit,unquote
import re, subprocess, sys
ROOT=Path(__file__).resolve().parents[1]
TESTS='continuation extended icons message network pacing packet presentation recording self-test state tour visual'.split()
PATTERNS={"AWS key ID":rb'\b(?:AKIA|ASIA)[A-Z0-9]{16}\b',"private key":rb'-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----',"GitHub token":rb'\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b',"credential URL":rb'https?://[^\s/@:]+:[^\s/@]+@[^\s/]+'}
def main():
    if (ROOT/'.git').exists():
        files=[ROOT/p.decode() for p in subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).split(b'\0') if p]
    else:
        files=[p for p in ROOT.rglob('*') if p.is_file() and not any(x in p.relative_to(ROOT).parts for x in ('__pycache__','.terraform','.git'))]
    errors=[]; count=0
    for p in files:
        n=p.relative_to(ROOT).as_posix()
        if p.is_symlink() or not p.is_file():errors.append((n,'missing or symlink'));continue
        if p.name in ('.env','terraform.tfvars') or p.suffix in ('.tfstate','.tfplan','.pem','.key','.pfx','.p12') or '.terraform' in p.parts or '.tfstate.' in p.name:errors.append((n,'sensitive filename'))
        b=p.read_bytes()
        if p.suffix not in ('.png','.jpg','.jpeg','.pdf','.ico','.woff','.woff2') and b'\0' not in b[:4096]:
            for k,pat in PATTERNS.items():
                if re.search(pat,b):errors.append((n,k))
        if p.suffix=='.md' and n!='docs/technical-notes.md':
            for target in re.findall(r'\]\(([^)]+)\)',b.decode('utf-8')):
                u=urlsplit(target.strip().strip('<>'))
                if u.scheme or u.netloc or not u.path:continue
                q=(p.parent/unquote(u.path)).resolve();count+=1
                if not q.is_relative_to(ROOT) or not q.exists():errors.append((n,'broken local link: '+u.path))
    for err in errors:print(*err,sep=': ')
    if errors:raise SystemExit(1)
    print(f'PASS: {count} local Markdown links and targeted sensitive-file checks')
    for t in TESTS:subprocess.run(['node','tests/'+t+'.mjs'],cwd=ROOT/'simulator',check=True,timeout=60)
if __name__=='__main__':main()
