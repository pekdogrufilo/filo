const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const child = require('node:child_process');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const start = source.indexOf('window.__aiPoliceGruplari =');
const end = source.indexOf('window.__aiPendingBelge = null;', start);
assert.ok(start >= 0 && end > start);
const script = source.slice(start,end);
const directory = fs.mkdtempSync(path.join(os.tmpdir(),'filo-ai-policy-'));
const htmlPath = path.join(directory,'test.html');
const html = `<!doctype html><html><body><input id="aiBelgeInput" type="file" multiple onchange="aiBelgeDosyalariSec(Array.from(this.files));this.value='';"><div id="chat"></div><pre id="result">RUNNING</pre><script>
const vehicles=[{id:'v1',plaka:'42 AAA 101',policeAdi:'old.pdf',sigortaTarihi:'2026-01-01'},{id:'v2',plaka:'42 BBB 102'}], documents=[{id:'old',ilgiliTip:'arac',ilgiliId:'v1',tur:'Sigorta',dosyaRef:'old_ref',versiyon:1,aktif:true}], aiMessages=[];
const OTO_BELGE_TURLERI={sigorta:{prefix:'police_',adiF:'policeAdi',tipF:'policeTip',tarihF:'sigortaTarihi'},kasko:{prefix:'kasko_',adiF:'kaskoBelgeAdi',tipF:'kaskoBelgeTip',tarihF:'kaskoBitis'}};
const data=new Map([['vehicles',JSON.stringify(vehicles)],['documents',JSON.stringify(documents)],['police_v1','data:old.pdf'],['old_ref','data:old.pdf']]); let nextId=0;
function plakaNormalize(s){return String(s||'').replace(/[^A-Za-z0-9]/g,'').toUpperCase();}
function normalizeExtractedDate(s){return s;} function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function getGeminiKey(){return true;} function requireAdmin(){return true;} function todayISO(){return '2026-12-12';} function yeniId(){return 'doc'+(++nextId);} function showToast(s){throw new Error(s);}
function renderAiPage(){document.getElementById('chat').innerHTML=aiMessages.map(m=>m.content).join('');}
function withStorageTimeout(p){return p;}
const storageAPI={async get(k){if(!data.has(k))throw new Error('bulunamadı');return {value:data.get(k)};},async set(k,v){data.set(k,v);return {value:v};}};
async function belgeVeriOku(file){return {dataUrl:'data:'+file.name,mime:'application/pdf'};}
async function belgeAnalizEtCoklu(file){return {kayitlar:[file.dataUrl.includes('one')?{plaka:'42 AAA 101',belgeTuru:'sigorta',tarih:'2027-01-01'}:{plaka:'42 BBB 102',belgeTuru:'kasko'}]};}
async function persist(){data.set('vehicles',JSON.stringify(vehicles));return true;}
async function persistDocuments(){data.set('documents',JSON.stringify(documents));return true;}
async function belgeDosyaSakla(label,value){const key='docver_'+(++nextId);data.set(key,value);return key;}
${script}
async function waitFor(fn){for(let count=0;count<100;count++){if(fn())return;await new Promise(r=>setTimeout(r,10));}throw new Error('Beklenen ekran gelmedi');}
window.onload=async()=>{try{
 const input=document.getElementById('aiBelgeInput'), transfer=new DataTransfer();
 transfer.items.add(new File(['one'],'one.pdf',{type:'application/pdf'})); transfer.items.add(new File(['two'],'two.pdf',{type:'application/pdf'}));
 input.files=transfer.files; input.dispatchEvent(new Event('change'));
 await waitFor(()=>document.querySelector('#chat button'));
 if(data.get('police_v1')!=='data:old.pdf')throw new Error('Onaydan önce kayıt değişti');
 if(!document.getElementById('chat').textContent.includes('one.pdf')||!document.getElementById('chat').textContent.includes('two.pdf'))throw new Error('Dosyalar listelenmedi');
 const checkbox=document.querySelector('#chat input[type=checkbox]'); if(!checkbox)throw new Error('Yenileme onayı yok');
 document.querySelectorAll('#chat button')[1].click(); if(!checkbox.checked)throw new Error('Toplu yenileme seçilmedi');
 if(data.get('police_v1')!=='data:old.pdf')throw new Error('Kaydetmeden önce poliçe değişti');
 document.querySelector('#chat button').click();
 await waitFor(()=>document.getElementById('chat').textContent.includes('Poliçe işlem sonuçları'));
 if(data.get('police_v1')!=='data:one.pdf'||data.get('kasko_v2')!=='data:two.pdf')throw new Error('İki kayıt da kaydedilmedi');
 if(!document.getElementById('chat').textContent.includes('Yenilendi; eski poliçe geçmişte korundu')||!document.getElementById('chat').textContent.includes('Kaydedildi ve geri okunarak doğrulandı'))throw new Error('Sonuçlar eksik');
 const saved=JSON.parse(data.get('documents')); if(saved.find(item=>item.id==='old').aktif!==false||data.get('old_ref')!=='data:old.pdf')throw new Error('Eski poliçe korunmadı');
 document.getElementById('result').textContent='BROWSER_OK';
 }catch(error){document.getElementById('result').textContent='BROWSER_FAIL: '+error.message;}};
</script></body></html>`;
fs.writeFileSync(htmlPath,html);
const edge='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
try {
  const result=child.spawnSync(edge,['--headless','--disable-gpu','--no-sandbox','--disable-extensions','--user-data-dir='+path.join(directory,'profile'),'--virtual-time-budget=10000','--dump-dom','file:///'+htmlPath.replace(/\\/g,'/')],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/<pre id="result">BROWSER_OK<\/pre>/,result.stdout.slice(-1500));
  console.log('AI bulk policy browser check passed.');
} finally {
  fs.rmSync(directory,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
