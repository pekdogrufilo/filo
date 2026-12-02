const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const child = require('node:child_process');

const root = path.join(__dirname, '..');
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'filo-tenant-test-'));
const inject = `<script>
window.addEventListener('load',()=>setTimeout(()=>{
  const result=document.createElement('pre'); result.id='tenant-test-result'; document.body.appendChild(result);
  try{
    function check(condition,message){if(!condition) throw new Error(message);}
    window.currentRole='admin';
    vehicles.length=0; expenses.length=0; sozlesmeler.length=0; sozlesmeGruplari.length=0;
    vehicles.push({id:'v1',plaka:'TEST001',durum:'Müsait',yer:'Eski Kiracı',kiraciAdi:'Eski Kiracı',sozlesmeBitis:'2026-01-01',kiraGecmisi:[]});
    vehicles.push({id:'v2',plaka:'TEST002',durum:'Kirada',yer:'Eski Kiracı',kiraciAdi:'Yeni Kiracı',kiraGecmisi:[]});
    openVehicleDetail('v1');
    let overlay=document.getElementById('vehicleDetailOverlay');
    let label=Array.from(overlay.querySelectorAll('div')).find(el=>el.textContent.trim()==='Çalıştığı Yer');
    check(label && label.nextElementSibling.textContent.trim()==='—','available vehicle displays old tenant');
    check(!overlay.textContent.includes('Kiralama Bilgileri'),'available vehicle displays old rental details');
    overlay.remove();
    openVehicleDetail('v2'); overlay=document.getElementById('vehicleDetailOverlay');
    label=Array.from(overlay.querySelectorAll('div')).find(el=>el.textContent.trim()==='Çalıştığı Yer');
    check(label && label.nextElementSibling.textContent.trim()==='Yeni Kiracı','active vehicle does not display current tenant');
    overlay.remove();
    window.filoTabloGoster();
    const rows=document.querySelectorAll('#filoTabloOv tbody tr');
    check(rows.length===2 && rows[0].children[3].textContent.trim()==='—','table displays old tenant for available vehicle');
    check(rows[1].children[3].textContent.trim()==='Yeni Kiracı','table does not display current tenant');
    check(vehicles[0].yer==='Eski Kiracı' && vehicles[0].kiraciAdi==='Eski Kiracı','display modified existing data');
    result.textContent='PASS: tenant display';
  }catch(error){result.textContent='FAIL: '+error.stack;}
},2000));
</script>`;
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('</body>', inject + '</body>');
const types = {'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.png':'image/png','.json':'application/json'};
const server = http.createServer((req,res)=>{
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/' || pathname==='/index.html'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(index);return;}
  const file = path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream'); fs.createReadStream(file).pipe(res);
});
function run(port,size,profile){
  return new Promise((resolve,reject)=>{
    const proc=child.spawn(edge,['--headless=new','--disable-gpu','--no-first-run','--disable-extensions','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--window-size='+size,'--user-data-dir='+path.join(directory,profile),'--virtual-time-budget=8000','--dump-dom','http://127.0.0.1:'+port+'/'],{windowsHide:true});
    let output=''; proc.stdout.on('data',chunk=>{output+=chunk;}); proc.stderr.resume();
    const timeout=setTimeout(()=>proc.kill(),45000);
    proc.on('error',error=>{clearTimeout(timeout);reject(error);});
    proc.on('close',code=>{clearTimeout(timeout);try{assert.equal(code,0);assert.match(output,/PASS: tenant display/);resolve();}catch(error){const match=output.match(/<pre id="tenant-test-result">([\s\S]*?)<\/pre>/);reject(new Error(size+': '+(match?match[1]:error.message)));}});
  });
}
server.listen(0,'127.0.0.1',async()=>{
  try{const port=server.address().port;await run(port,'1440,900','desktop');await run(port,'1024,768','tablet');console.log('Tenant display browser checks passed at desktop and tablet sizes.');}
  catch(error){console.error(error);process.exitCode=1;}
  finally{server.close();try{fs.rmSync(directory,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch(error){console.error(error);process.exitCode=1;}}
});
