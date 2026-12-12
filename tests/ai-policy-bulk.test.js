const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const start = source.indexOf('window.__aiPoliceGruplari =');
const end = source.indexOf('window.__aiPendingBelge = null;', start);
assert.ok(start >= 0 && end > start);
assert.match(source, /id="aiBelgeInput"[^>]*multiple[^>]*aiBelgeDosyalariSec/);
assert.match(source, /kayitlar\.some\(bilgi=>\['sigorta','kasko'\]/);

function fixture(options = {}) {
  const vehicles = [
    {id:'v1', plaka:'42 AAA 101', sigortaTarihi:'2026-01-01'},
    {id:'v2', plaka:'42 BBB 102'},
    {id:'v3', plaka:'42 CCC 103', policeAdi:'mevcut.pdf'},
  ];
  const documents = [];
  const data = new Map([['vehicles', JSON.stringify(vehicles)], ['documents', '[]']]);
  const writes = [];
  let counter = 0;
  const context = {
    window:{}, vehicles, documents, aiMessages:[],
    OTO_BELGE_TURLERI:{
      sigorta:{prefix:'police_', adiF:'policeAdi', tipF:'policeTip', tarihF:'sigortaTarihi'},
      kasko:{prefix:'kasko_', adiF:'kaskoBelgeAdi', tipF:'kaskoBelgeTip', tarihF:'kaskoBitis'},
    },
    plakaNormalize:value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,''),
    normalizeExtractedDate:value=>value,
    esc:value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),
    getGeminiKey:()=>true, renderAiPage:()=>{}, showToast:()=>{}, requireAdmin:()=>true,
    todayISO:()=> '2026-12-12', yeniId:()=>`d${++counter}`,
    withStorageTimeout:promise=>promise,
    belgeVeriOku:async file=>({dataUrl:`data:${file.name}`,mime:'application/pdf'}),
    belgeAnalizEtCoklu:async pre=>({kayitlar:options.analyses[pre.dataUrl]}),
    storageAPI:{
      async get(key) {
        if(options.failRead === key) throw new Error('bağlantı hatası');
        if(!data.has(key)) throw new Error('bulunamadı');
        return {key,value:data.get(key)};
      },
      async set(key,value) {
        writes.push(key);
        if(options.failWrite === key) throw new Error('yazma hatası');
        data.set(key,value);
        return {key,value};
      },
    },
  };
  context.persist = async()=>{
    if(options.failPersist) return false;
    data.set('vehicles', JSON.stringify(vehicles));
    return true;
  };
  context.persistDocuments = async()=>{
    if(options.failDocuments) return false;
    data.set('documents', JSON.stringify(documents));
    return true;
  };
  context.belgeDosyaSakla = async(label,value)=>{
    const key = `docver_${label}_${++counter}`;
    await context.storageAPI.set(key,value);
    return key;
  };
  vm.createContext(context);
  vm.runInContext(source.slice(start,end),context);
  return {context,vehicles,documents,data,writes};
}

async function select(context,files) {
  await context.aiBelgeDosyalariSec(files.map(name=>({name,size:20,type:'application/pdf'})));
  const groups = Object.entries(context.window.__aiPoliceGruplari);
  assert.equal(groups.length,1);
  return groups[0];
}

(async()=>{
  {
    const analyses = {
      'data:bir.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta',tarih:'2027-01-01',tutar:20000}],
      'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'kasko',tarih:'2027-02-01'}],
      'data:uc.pdf':[{plaka:'42 CCC 103',belgeTuru:'sigorta'}],
      'data:dort.pdf':[{plaka:'42 YYY 999',belgeTuru:'sigorta'}],
    };
    const {context,vehicles,data,writes} = fixture({analyses});
    const [id,group] = await select(context,['bir.pdf','iki.pdf','uc.pdf','dort.pdf']);
    assert.equal(writes.length,0,'save must require explicit confirmation');
    assert.equal(group.satirlar.length,4);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/Kaydedildi ve geri okunarak doğrulandı/);
    assert.match(group.satirlar[1].durum,/Kaydedildi ve geri okunarak doğrulandı/);
    assert.match(group.satirlar[2].durum,/mevcut poliçe/);
    assert.match(group.satirlar[3].durum,/Atlandı/);
    assert.equal(vehicles[0].sigortaTarihi,'2027-01-01');
    assert.equal(data.get('police_v1'),'data:bir.pdf');
    assert.equal(data.get('kasko_v2'),'data:iki.pdf');
    assert.equal(vehicles[2].policeAdi,'mevcut.pdf');
    const before = writes.length;
    await context.aiPoliceGrubunuKaydet(id);
    assert.equal(writes.length,before,'completed batch must not run again');
  }
  {
    const analyses = {'data:bir.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta'}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'sigorta'}]};
    const {context,writes} = fixture({analyses,failPersist:true});
    const [id,group] = await select(context,['bir.pdf','iki.pdf']);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/doğrulanamadı/);
    assert.match(group.satirlar[1].durum,/İşlenmedi/);
    assert.ok(!writes.includes('police_v2'));
  }
  {
    const analyses = {'data:bir.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta'}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'sigorta'}]};
    const {context,data,writes} = fixture({analyses});
    data.set('police_v1','orijinal');
    const [id,group] = await select(context,['bir.pdf','iki.pdf']);
    await context.aiPoliceGrubunuKaydet(id);
    assert.equal(data.get('police_v1'),'orijinal');
    assert.ok(!writes.includes('police_v1'));
    assert.match(group.satirlar[0].durum,/mevcut poliçe dosyası/);
    assert.match(group.satirlar[1].durum,/Kaydedildi/);
  }
  {
    const {context} = fixture({analyses:{}});
    const group = {satirlar:[]};
    context.aiPoliceSatirlariEkle(group,{name:'toplu.pdf'},{dataUrl:'data:toplu',mime:'application/pdf'},[
      {plaka:'42 AAA 101',belgeTuru:'sigorta',tutar:1000},
      {plaka:'42 BBB 102',belgeTuru:'kasko'},
      {plaka:'42 AAA 101',belgeTuru:'masraf',tutar:50},
    ]);
    assert.equal(group.satirlar.length,3);
    assert.equal(group.satirlar[0].durum,'Kontrol bekliyor');
    assert.equal(group.satirlar[1].durum,'Kontrol bekliyor');
    assert.match(group.satirlar[2].durum,/Atlandı/);
  }
  {
    const analyses = {'data:bir.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta'}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'sigorta'}]};
    const {context,writes} = fixture({analyses,failDocuments:true});
    const [id,group] = await select(context,['bir.pdf','iki.pdf']);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/Belge merkezi kaydı doğrulanamadı/);
    assert.match(group.satirlar[1].durum,/İşlenmedi/);
    assert.ok(!writes.includes('police_v2'));
  }
  {
    const analyses = {'data:bir.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta'}], 'data:iki.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta'}]};
    const {context, data, writes} = fixture({analyses});
    const remote = JSON.parse(data.get('vehicles'));
    remote[0].policeAdi = 'uzaktan.pdf';
    data.set('vehicles',JSON.stringify(remote));
    const [id,group] = await select(context,['bir.pdf','iki.pdf']);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/güncel kayıtta poliçe var/);
    assert.match(group.satirlar[1].durum,/tekrarlanıyor/);
    assert.ok(!writes.includes('police_v1'));
  }
  {
    const analyses = {'data:bir.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta'}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'sigorta'}]};
    const {context,writes} = fixture({analyses,failRead:'documents'});
    const [id,group] = await select(context,['bir.pdf','iki.pdf']);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/doğrulanamadı/);
    assert.match(group.satirlar[1].durum,/İşlenmedi/);
    assert.equal(writes.length,0);
  }
  {
    const analyses = {'data:bir.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta'}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'sigorta'}]};
    const {context,writes} = fixture({analyses});
    const [id,group] = await select(context,['bir.pdf','iki.pdf']);
    context.aiPoliceVazgec(id);
    await context.aiPoliceGrubunuKaydet(id);
    assert.equal(group.durum,'iptal');
    assert.equal(writes.length,0);
  }
  {
    const analyses = {'data:yeni.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta',tarih:'2027-01-01'}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'kasko'}]};
    const {context,vehicles,documents,data} = fixture({analyses});
    vehicles[0].policeAdi='eski.pdf';
    data.set('vehicles',JSON.stringify(vehicles));
    data.set('police_v1','data:eski.pdf');
    documents.push({id:'old',ilgiliTip:'arac',ilgiliId:'v1',tur:'Sigorta',dosyaRef:'eski-ref',versiyon:1,aktif:true});
    data.set('documents',JSON.stringify(documents));
    data.set('eski-ref','data:eski.pdf');
    const [id,group] = await select(context,['yeni.pdf','iki.pdf']);
    context.aiPoliceYenileSec(id,0,true);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/Yenilendi; eski poliçe geçmişte korundu/);
    assert.equal(data.get('police_v1'),'data:yeni.pdf');
    assert.equal(vehicles[0].sigortaTarihi,'2027-01-01');
    const saved=JSON.parse(data.get('documents'));
    assert.equal(saved.find(item=>item.id==='old').aktif,false);
    const backup=saved.find(item=>item.ilgiliId==='v1' && item.aktif===false && item.id!=='old');
    assert.ok(backup);
    assert.equal(data.get(backup.dosyaRef),'data:eski.pdf');
    assert.equal(saved.filter(item=>item.ilgiliId==='v1' && item.aktif===true).length,1);
  }
  for(const newDate of ['2025-12-31','2026-01-01','','2027-02-30']){
    const analyses = {'data:yeni.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta',tarih:newDate}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'kasko'}]};
    const {context,vehicles,data,writes} = fixture({analyses});
    vehicles[0].policeAdi='eski.pdf';
    data.set('vehicles',JSON.stringify(vehicles));
    data.set('police_v1','data:eski.pdf');
    const [id,group] = await select(context,['yeni.pdf','iki.pdf']);
    context.aiPoliceYenileSec(id,0,true);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/tarih/);
    assert.equal(data.get('police_v1'),'data:eski.pdf');
    assert.ok(!writes.includes('police_v1'));
  }
  {
    const analyses = {'data:yeni.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta',tarih:'2027-01-01'}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'kasko'}]};
    const {context,vehicles,data,writes} = fixture({analyses,failDocuments:true});
    vehicles[0].policeAdi='eski.pdf';
    data.set('vehicles',JSON.stringify(vehicles));
    data.set('police_v1','data:eski.pdf');
    const [id,group] = await select(context,['yeni.pdf','iki.pdf']);
    context.aiPoliceYenileSec(id,0,true);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/Eski poliçenin geçmiş kaydı doğrulanamadı/);
    assert.equal(data.get('police_v1'),'data:eski.pdf');
    assert.ok(!writes.includes('police_v1'));
    assert.match(group.satirlar[1].durum,/İşlenmedi/);
  }
  {
    const analyses = {'data:yeni.pdf':[{plaka:'42 AAA 101',belgeTuru:'sigorta',tarih:'2027-01-01'}], 'data:iki.pdf':[{plaka:'42 BBB 102',belgeTuru:'kasko'}]};
    const {context,vehicles,data,writes} = fixture({analyses});
    vehicles[0].policeAdi='eski.pdf';
    data.set('vehicles',JSON.stringify(vehicles));
    const [id,group] = await select(context,['yeni.pdf','iki.pdf']);
    context.aiPoliceYenileSec(id,0,true);
    await context.aiPoliceGrubunuKaydet(id);
    assert.match(group.satirlar[0].durum,/eski poliçe dosyası okunamıyor/);
    assert.ok(!writes.includes('police_v1'));
  }
  console.log('AI bulk policy checks passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
