"""Prepare a coherent newer PWA release, optionally restoring older app logic.
This only prepares files: it does not push, reset Git history, or change user data.
"""
import argparse,json,re,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
# Preserve the manifest identity from the last public app, independent of build.
STABLE_START='./index.html?v=938'
EXTENSIONS={'.js','.css','.html','.webmanifest','.svg','.png','.ico','.wasm','.woff','.woff2'}
def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
def prepare(build,restore=None,output=None,rollback=None):
 html=(ROOT/'index.html').read_text(encoding='utf-8-sig')
 match=re.search(r'class="app-version">v(\d+)\.(\d+)',html)
 current=int(match[1])*100+int(match[2])
 if build<=current:raise ValueError(f'New build {build} must exceed current build {current}')
 if restore and output is None and git('status','--porcelain').strip():raise ValueError('Commit working changes before restoring app logic')
 target=Path(output).resolve() if output else ROOT
 target.mkdir(parents=True,exist_ok=True)
 if restore:
  paths=git('ls-tree','-r','--name-only',restore).decode().splitlines()
  payload={name:git('show',f'{restore}:{name}') for name in paths if Path(name).suffix in EXTENSIONS and (len(Path(name).parts)==1 or name.startswith('vendor/')) and name not in {'sw.js','app-updates.js','app-updates.css'}}
 else:
  payload={p.relative_to(ROOT).as_posix():p.read_bytes() for p in ROOT.iterdir() if p.is_file() and p.suffix in EXTENSIONS and p.name!='sw.js'}
  for p in (ROOT/'vendor').rglob('*'):
   if p.is_file() and not any(part.startswith('.') for part in p.relative_to(ROOT).parts):payload[p.relative_to(ROOT).as_posix()]=p.read_bytes()
 payload['app-updates.js']=(ROOT/'app-updates.js').read_bytes()
 payload['app-updates.css']=(ROOT/'app-updates.css').read_bytes()
 app=payload['app.js'].decode('utf-8-sig').replace('\r\n','\n')
 # Move the old immediate-reload service-worker block into app-updates.js.
 app=re.sub(r'  if \("serviceWorker" in navigator\) \{.*?\n  \}\n\n(?=  updateInstallButtons\(\);)', '', app, count=1,flags=re.S)
 if re.search(r'navigator\.serviceWorker\s*\.register',app):raise ValueError('Legacy service worker registration was not removed')
 payload['app.js']=app.encode()
 version=f'{build//100}.{build%100:02d}'
 for name,data in list(payload.items()):
  if '/' in name or Path(name).suffix not in {'.js','.html','.css','.webmanifest'}:continue
  text=data.decode('utf-8-sig')
  text=re.sub(r'\?v=\d+',f'?v={build}',text)
  if name=='index.html':
   text=re.sub(r'(class="app-version">)v[\d.]+',rf'\g<1>v{version}',text)
   if 'href="app-updates.css' not in text:text=text.replace('</head>',f'  <link rel="stylesheet" href="app-updates.css?v={build}">\n  </head>')
   if 'src="app-updates.js' not in text:text=text.replace('  </body>',f'    <script src="app-updates.js?v={build}" defer></script>\n  </body>')
  if name=='manifest.webmanifest':
   manifest=json.loads(text);manifest['start_url']=STABLE_START;text=json.dumps(manifest,ensure_ascii=False,indent=2)+'\n'
  payload[name]=text.encode()
 old_meta=json.loads((ROOT/'release.json').read_text()) if (ROOT/'release.json').exists() else {}
 metadata={'version':version,'build':build,'restoredFrom':restore,'rollbackRef':rollback or old_meta.get('rollbackRef')}
 payload['release.json']=(json.dumps(metadata,indent=2)+'\n').encode()
 for name,data in payload.items():
  path=target/name;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
 # Include the CV runtime, so the first counter start also works offline.
 assets=['./','./index.html',STABLE_START,f'./index.html?v={build}']
 for p in sorted(target.iterdir()):
  if not p.is_file() or p.name in {'sw.js','index.html'}:continue
  if p.suffix in {'.js','.css','.webmanifest'}:assets.append(f'./{p.name}?v={build}')
  elif p.suffix in {'.png','.svg','.ico'} or p.name=='release.json':assets.append('./'+p.name)
 for p in sorted((target/'vendor').rglob('*')):
  if p.is_file() and p.suffix in EXTENSIONS and not any(part.startswith('.') for part in p.relative_to(target).parts):assets.append('./'+p.relative_to(target).as_posix())
 template=(ROOT/'scripts/sw-template.js').read_text(encoding='utf-8-sig')
 (target/'sw.js').write_text(template.replace('__BUILD__',str(build)).replace('__ASSETS__',json.dumps(assets,indent=2)),encoding='utf-8')
 return {'output':str(target),'release':metadata,'assets':len(assets)}
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--build',type=int,required=True);parser.add_argument('--restore-ref');parser.add_argument('--output-dir');parser.add_argument('--rollback-ref');args=parser.parse_args()
 try:print(json.dumps(prepare(args.build,args.restore_ref,args.output_dir,args.rollback_ref),ensure_ascii=False))
 except (ValueError,subprocess.CalledProcessError) as error:parser.exit(1,str(error)+'\n')
