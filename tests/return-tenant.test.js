const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `Missing section: ${start}`);
  return source.slice(from, to);
}
const display = section('function guncelKiraciAdi(', '\nfunction esc(');
const returnWorkflow = section('async function saveIade(', '\n// FAZ4 Part B.5: İade sonrası');
const quickWorkflow = section('async function kirayaVerVeSozlesme(', '\nasync function fisBelgeGor(');
const wizardWorkflow = section('async function ykTeslimEt(', '\nfunction renderKiralamaPage(');

async function testReturn() {
  const fields = {
    iadeKmBas: {value: '1000'}, iadeKmBitis: {value: '2000'},
    iadeKiraBas: {value: '2026-01-01'}, iadeIadeTarih: {value: '2026-02-01'},
    iadeKmLimiti: {value: ''}, iadeYakit: {value: 'Boş'}, iadeHasar: {value: 'Hasarsız'},
    iadeNot: {value: ''}, iadeTutanak: {checked: false},
  };
  const vehicle = {id:'v1', plaka:'TEST001', durum:'Kirada', yer:'Eski yer', kiraciAdi:'Son kiracı', kiraciTel:'555', kiraciVergi:'111', kiraciAdres:'Adres', kiraciEhliyet:'EH', customerId:'c1', sonKm:1000, kiraGecmisi:[{kiraci:'Önceki kiracı'}]};
  const rental = {id:'r1', vehicleId:'v1', customerId:'c1', durum:'teslimEdildi', teslimKontrol:{km:1000, yakitSeviyesi:'Boş'}};
  const context = {
    vehicles:[vehicle], rentals:[rental], sozlesmeler:[], document:{getElementById:id=>fields[id]||null},
    showToast:()=>{}, confirm:()=>true, todayISO:()=> '2026-02-01', monthsBetweenDates:()=>1,
    buildIadeFotoFields:async()=>({}), kontrolListesiOku:()=>({}), rentalAcikBul:()=>rental,
    persist:async()=>true, persistRentals:async()=>true, persistSozlesmeler:async()=>true,
    render:()=>{}, renderStatMasraf:()=>{}, logActivity:()=>{}, esc:value=>value,
    YAKIT_SEVIYE_INDEKS:{'Boş':0}, TAHMINI_DEPO_LITRE:50, TAHMINI_YAKIT_FIYATI_TL:40,
  };
  vm.createContext(context);
  vm.runInContext(display + returnWorkflow, context);
  await context.saveIade(vehicle.id);
  const returned = context.vehicles[0];
  assert.equal(returned.durum, 'Müsait');
  for (const field of ['kiraciAdi','kiraciTel','kiraciVergi','kiraciAdres','kiraciEhliyet','customerId']) assert.equal(returned[field], undefined, field);
  assert.equal(returned.yer, 'Eski yer');
  assert.equal(returned.kiraGecmisi[0].kiraci, 'Önceki kiracı');
  assert.equal(returned.kiraGecmisi[1].kiraci, 'Son kiracı');
  assert.equal(rental.customerId, 'c1');
  assert.equal(rental.durum, 'kapandi');
  assert.equal(context.guncelKiraciAdi(returned), '');
  assert.equal(context.guncelKiraciAdi({durum:'Müsait', yer:'Eski yer', kiraciAdi:'Eski kiracı'}), '');
  assert.equal(context.guncelKiraciAdi({durum:'Kirada', yer:'Eski yer', kiraciAdi:'Yeni kiracı'}), 'Yeni kiracı');
  assert.equal(context.guncelKiraciAdi({durum:'Kirada', yer:'Eski kayıt'}), 'Eski kayıt');
  assert.equal(context.guncelKiraciAdi({durum:'Serviste', kiraciAdi:'Mevcut kiracı'}), 'Mevcut kiracı');
}

async function testQuickRental() {
  const vehicle = {id:'v1', plaka:'TEST001', durum:'Müsait', yer:'Eski yer', kiraciTel:'555', kiraciVergi:'111', kiraciAdres:'Adres', kiraciEhliyet:'EH'};
  const fields = {
    krKiraci:{value:'Yeni kiracı'}, krBas:{value:'2026-01-01'}, krBitis:{value:'2027-01-01'},
    krDepozito:{value:''}, krKmLimit:{value:''}, krKmAsim:{value:''}, krRenk:{value:''},
    krVKN:{value:''}, krTel:{value:''}, krAdres:{value:''}, krEhliyet:{value:''},
    krTip:{value:''}, krNotlar:{value:''}, krKira_0:{value:'1000'}, krTkm_0:{value:'1000'}, kiralaModal:{},
  };
  const context = {
    vehicles:[vehicle], document:{getElementById:id=>fields[id]||null, querySelectorAll:()=>[{value:'v1'}]},
    requireAdmin:()=>true, customerIdAdaGoreBul:()=>null, sozTaslaklari:{baslat:async()=>true}, persist:async()=>false,
  };
  vm.createContext(context);
  vm.runInContext(quickWorkflow, context);
  await context.kirayaVerVeSozlesme('pdf');
  const rented = context.vehicles[0];
  assert.equal(rented.kiraciAdi, 'Yeni kiracı');
  for (const field of ['kiraciTel','kiraciVergi','kiraciAdres','kiraciEhliyet']) assert.equal(rented[field], '', field);
}

async function testWizardRental() {
  const vehicle = {id:'v1', plaka:'TEST001', durum:'Müsait', kiraciAdi:'Eski kiracı', kiraciTel:'555', kiraciVergi:'111', kiraciAdres:'Adres', kiraciEhliyet:'EH'};
  const rental = {id:'r1',vehicleId:'v1',durum:'sozlesmeHazir',sozlesmeId:'s1',baslangic:'2026-01-01',bitis:'2027-01-01'};
  const contract = {id:'s1',data:{kiraci:'Yeni kiracı'}};
  const fields = {ykModal:{}, ykTeslimKm:{value:'1000'}, ykTeslimYakit:{value:'Boş'}};
  const context = {
    vehicles:[vehicle], rentals:[rental], sozlesmeler:[contract], customers:[], ykSihirbazState:{rentalId:'r1'},
    document:{getElementById:id=>fields[id]||null}, sozTeslimFotoSayisi:()=>1, sozTaslaklari:{baslat:async()=>true},
    kontrolListesiOku:()=>({}), persist:async()=>false,
  };
  vm.createContext(context);
  vm.runInContext(wizardWorkflow, context);
  await context.ykTeslimEt();
  const rented = context.vehicles[0];
  assert.equal(rented.kiraciAdi, 'Yeni kiracı');
  for (const field of ['kiraciTel','kiraciVergi','kiraciAdres','kiraciEhliyet']) assert.equal(rented[field], '', field);
}

(async()=>{
  await testReturn();
  await testQuickRental();
  await testWizardRental();
  console.log('Return and tenant information checks passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
