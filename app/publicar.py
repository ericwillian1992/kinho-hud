# Monta a pasta do GitHub: app/ + versao.json. Uso: python3 publicar.py <pasta-do-repositorio> "novidade 1" "novidade 2"
import hashlib, json, os, shutil, sys
A = os.path.dirname(os.path.abspath(__file__)); R = sys.argv[1]
P = ['LEIA-ME.txt', 'dados', 'inicio.js', 'lib', 'main.js', 'modulos', 'motor', 'package.json', 'preload.js', 'publicar.py', 'teste.js', 'ui']
L = {}
for p in P:
    q = os.path.join(A, p)
    for f in ([q] if os.path.isfile(q) else sorted(os.path.join(d, n) for d, _, ns in os.walk(q) for n in ns)):
        L[os.path.relpath(f, A).replace(os.sep, '/')] = hashlib.sha256(open(f, 'rb').read()).hexdigest()
v = {'versao': json.load(open(os.path.join(A, 'package.json')))['version'], 'novidades': sys.argv[2:], 'arquivos': L}
json.dump(v, open(os.path.join(A, 'versao.json'), 'w'), ensure_ascii=False, indent=1)
shutil.copy(os.path.join(A, 'versao.json'), os.path.join(R, 'versao.json'))
for c in L:
    d = os.path.join(R, 'app', c); os.makedirs(os.path.dirname(d), exist_ok=True); shutil.copy(os.path.join(A, c), d)
for d, _, ns in os.walk(os.path.join(R, 'app')):
    for n in ns:
        c = os.path.relpath(os.path.join(d, n), os.path.join(R, 'app')).replace(os.sep, '/')
        if c not in L: os.remove(os.path.join(d, n))
print(v['versao'], len(L), 'arquivos')
