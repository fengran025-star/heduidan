import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
const wrapper=fileURLToPath(new URL('node_modules/wrangler/bin/wrangler.js',import.meta.url));
const local='wrangler.local.jsonc';
function run(args,capture=false){
  const p=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',stdio:capture?['inherit','pipe','inherit']:'inherit',windowsHide:true});
  if(p.error)throw p.error;
  if(p.status!==0)throw Error('Command failed: '+args.slice(1,4).join(' '));
  return p.stdout;
}
const wr=(args,read=false)=>run([wrapper,...args],read);
function list(){
  const raw=wr(['d1','list','--json'],true);
  const data=JSON.parse(raw.trim());
  if(!Array.isArray(data))throw Error('Expected a D1 database list');
  return data;
}
function main(){
  const args=process.argv.slice(2);
  if(args.length&&!(args.length===1&&args[0]==='--usage'))throw Error('Use npm run deploy or npm run usage');
  const usage=args[0]==='--usage';
  const cfg=JSON.parse(readFileSync(new URL('wrangler.jsonc',import.meta.url),'utf8'));
  const binding=cfg.d1_databases[0];
  let db=list().find(x=>x.name===binding.database_name);
  if(!db&&!usage){
    wr(['d1','create',binding.database_name,'--location','apac','--no-update-config']);
    db=list().find(x=>x.name===binding.database_name);
  }
  if(!db||!db.uuid)throw Error('D1 数据库尚未创建。请先完成官方登录，再运行 npm run deploy。');
  binding.database_id=db.uuid;
  writeFileSync(new URL(local,import.meta.url),JSON.stringify(cfg,null,2)+'\n');
  if(usage){
    wr(['d1','execute','DB','--remote','--config',local,'--command','SELECT * FROM demo_budget_status']);
    return;
  }
  run(['build.mjs']);
  wr(['d1','migrations','apply','DB','--remote','--force','--config',local]);
  wr(['deploy','--config',local]);
}
try{main();}catch(e){console.error(e.message);process.exitCode=1;}
