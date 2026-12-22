/* ===== مرتبي — core: state, storage, rules ===== */
'use strict';

const KEY = 'mrtby.v2';
const T = {
  EXPENSE:'expense', INCOME:'income', BONUS:'bonus', DEDUCTION:'deduction',
  LATENESS:'lateness', PERMISSION:'permission', ABSENCE:'absence',
  OVERTIME:'overtime', DAYOFF:'dayoff', ADVANCE:'advance', CUSTODY:'custody'
};
const LABELS = {
  expense:'مصروف', income:'دخل', bonus:'بونص', deduction:'خصم', lateness:'تأخير',
  permission:'إذن', absence:'غياب', overtime:'أوفر تايم', dayoff:'عمل يوم إجازة',
  advance:'سلفة', custody:'عهدة'
};
const UNITS = { expense:'money', income:'money', bonus:'money', deduction:'money',
  lateness:'min', permission:'min', overtime:'hour', absence:'day', dayoff:'day',
  advance:'money', custody:'money' };
const CATS = { home:'البيت', work:'الشغل', errand:'مأمورية', other:'أخرى' };
const NATURE = { work:'يوم عمل', leave:'إجازة', absent:'غياب', home:'في المنزل' };
const WEEK_AR = ['الأحد','الاتنين','التلات','الأربع','الخميس','الجمعة','السبت'];
const WEEK_SHORT = ['أحد','تنين','تلات','أربع','خميس','جمعة','سبت'];
const MONTHS_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

const DEFAULT_SETTINGS = {
  base_salary: 7000,
  shift_start: '',
  overtime_start: '17:30',
  grace_minutes: 15,
  lateness_per_hour: null,
  permission_per_hour: null,
  absence_per_day: null,
  overtime_per_hour: null,
  dayoff_per_day: null,
  insurance_on: false, insurance_mode: 'law', insurance_rate: 11, insurance_manual: null, insurance_base: null,
  tax_on: false, tax_manual: null,
  work_spend: 'recorded',
  net_alert: null
};

/* ---------- storage ---------- */
function emptyState(){
  return { v:2, demo:true, settings: Object.assign({}, DEFAULT_SETTINGS), days:{} };
}
function load(){
  try{
    const raw = localStorage.getItem(KEY);
    if(!raw) return seed();
    const s = JSON.parse(raw);
    s.settings = Object.assign({}, DEFAULT_SETTINGS, s.settings||{});
    s.days = s.days || {};
    return s;
  }catch(e){ return seed(); }
}
function save(){
  try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){}
}
function seed(){
  const s = emptyState();
  const Y = new Date().getFullYear(), M = new Date().getMonth()+1;
  const k = (d)=> keyOf(new Date(Y, M-1, d));
  const add = (d, type, value, note, extra)=>{
    const day = s.days[k(d)] || (s.days[k(d)] = {entries:[]});
    day.entries.push(Object.assign({ id: uid(), type, value, unit: UNITS[type], note: note||'', at: Date.now() }, extra||{}));
  };
  s.days[k(8)] = { nature:'absent', entries:[] };
  s.days[k(9)] = { nature:'absent', entries:[] };
  add(3, T.EXPENSE, 17, 'سيدي بشر', {cat:'work', dir:'out'});
  add(3, T.EXPENSE, 6, 'لحسني', {cat:'work', dir:'back'});
  add(3, T.EXPENSE, 15, 'شاي', {cat:'other'});
  add(10, T.EXPENSE, 60, 'مصلحة الضرائب', {cat:'errand'});
  add(10, T.EXPENSE, 40, 'تاكسي', {cat:'work', dir:'out'});
  add(10, T.BONUS, 200, 'بونص المأمورية', {pending:true});
  add(15, T.EXPENSE, 85, 'بقالة', {cat:'home'});
  add(19, T.EXPENSE, 30, 'مواصلات', {cat:'work', dir:'out'});
  add(21, T.EXPENSE, 120, 'دوا', {cat:'home'});
  return s;
}
let _n = 0;
let S = load();

/* ---------- helpers ---------- */
function uid(){ return 'e' + Date.now().toString(36) + (_n++).toString(36); }
function pad(n){ return n<10 ? '0'+n : ''+n; }
function keyOf(d){ return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function dateOf(k){ const [y,m,d] = k.split('-').map(Number); return new Date(y, m-1, d); }
function todayKey(){ return keyOf(new Date()); }
function fmt(v){
  const n = Number(v||0);
  if(Math.abs(n - Math.round(n)) < 0.005) return Math.round(n).toLocaleString('en-US');
  return n.toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:2});
}
function fmt2(v){ const n=Number(v||0); return n.toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:2}); }
function num(v){ if(v===null||v===undefined||v==='') return null; const n=Number(String(v).replace(/[^\d.\-]/g,'')); return isFinite(n)?n:null; }
function dur(min){
  const m = Number(min||0);
  if(m < 60) return fmt(m) + ' د';
  return fmt(m/60) + ' س';
}
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function dayLabel(k){ const d = dateOf(k); return WEEK_AR[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth()+1); }
function monthLabel(y,m){ return MONTHS_AR[m-1] + ' ' + y; }

/* ---------- calendar rules (bot: الجمعة راحة) ---------- */
function workingDays(y,m){
  const last = new Date(y, m, 0).getDate();
  let n = 0;
  for(let d=1; d<=last; d++) if(new Date(y, m-1, d).getDay() !== 5) n++;
  return n;
}
function monthBounds(y,m){ return [new Date(y,m-1,1), new Date(y,m,0)]; }
function weekBounds(d){
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay()+1)%7));
  return [start, new Date(start.getFullYear(), start.getMonth(), start.getDate()+5)];
}

/* ---------- day math (ported from the bot's core.py) ---------- */
function dayInfo(k){ return S.days[k] || {entries:[]}; }
function dayEntries(k){ return (S.days[k] && S.days[k].entries) || []; }

function absenceDays(k){
  let total = 0;
  for(const e of dayEntries(k)) if(e.type === T.ABSENCE) total += Number(e.value||0);
  const info = dayInfo(k);
  if(!total && info.nature === 'absent') total = 1;
  if(total && dateOf(k).getDay() === 6) total = Math.max(total, 2); // السبت بيومين
  return total;
}
function dayTotals(k){
  const t = { expense:0, income:0, bonus:0, deduction:0, lateness:0, permission:0,
    overtime:0, dayoff:0, advance:0, custody:0, pending:0, pendingN:0,
    home:0, work:0, errand:0, other:0 };
  for(const e of dayEntries(k)){
    const v = Number(e.value||0);
    if(e.type === T.BONUS && e.pending){ t.pending += v; t.pendingN++; continue; }
    t[e.type] = (t[e.type]||0) + v;
    if(e.type === T.EXPENSE) t[e.cat||'other'] = (t[e.cat||'other']||0) + v;
  }
  t.absence = absenceDays(k);
  return t;
}
function rangeTotals(from, to){
  const t = { expense:0, income:0, bonus:0, deduction:0, lateness:0, permission:0,
    overtime:0, dayoff:0, advance:0, custody:0, pending:0, pendingN:0,
    home:0, work:0, errand:0, other:0, absence:0 };
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while(d <= to){
    const k = keyOf(d);
    if(S.days[k]){
      const dt = dayTotals(k);
      for(const key in dt) t[key] = (t[key]||0) + dt[key];
    }
    d.setDate(d.getDate()+1);
  }
  return t;
}
function monthTotals(y,m){ const [a,b] = monthBounds(y,m); return rangeTotals(a,b); }

/* ---------- the salary calculation ---------- */
function absenceRate(y,m){
  const typed = num(S.settings.absence_per_day);
  if(typed !== null) return { rate: typed, note: '' };
  const base = num(S.settings.base_salary);
  const wd = workingDays(y,m);
  if(base && wd) return { rate: base/wd, note: 'خصم اليوم = ' + fmt(base) + ' ÷ ' + wd + ' يوم عمل = ' + fmt2(base/wd) + ' ج' };
  return { rate: null, note: '' };
}
function payMonth(y,m){
  const s = S.settings;
  const t = monthTotals(y,m);
  const base = num(s.base_salary);
  const otRate = num(s.overtime_per_hour);
  const doRate = num(s.dayoff_per_day);
  const lateRate = num(s.lateness_per_hour);
  const permRate = num(s.permission_per_hour);
  const grace = num(s.grace_minutes) || 0;
  const ab = absenceRate(y,m);
  const missing = [];
  const lines = [];

  let total = base || 0;
  lines.push({ l:'المرتب الأساسي', v: base || 0, sign: 1, k:'base' });

  if(t.overtime){
    if(otRate !== null){
      const add = t.overtime * otRate;
      lines.push({ l:'أوفر تايم', sub: fmt(t.overtime) + ' ساعة × ' + fmt(otRate), v:add, sign:1 });
      total += add;
    } else { missing.push('أجر ساعة الأوفر تايم'); lines.push({ l:'أوفر تايم', sub: fmt(t.overtime)+' ساعة — محتاج أجر الساعة', v:null, sign:1 }); }
  }
  if(t.dayoff){
    if(doRate !== null){
      const add = t.dayoff * doRate;
      lines.push({ l:'عمل يوم إجازة', sub: fmt(t.dayoff) + ' يوم × ' + fmt(doRate), v:add, sign:1 });
      total += add;
    } else { missing.push('أجر يوم الأجازة'); lines.push({ l:'عمل يوم إجازة', sub: fmt(t.dayoff)+' يوم — محتاج أجر اليوم', v:null, sign:1 }); }
  }
  if(t.bonus){
    lines.push({ l:'بونص', v:t.bonus, sign:1 });
    total += t.bonus;
  }
  const lateMin = Math.max(0, t.lateness - grace);
  if(t.lateness){
    if(lateRate !== null){
      const ded = lateMin/60 * lateRate;
      lines.push({ l:'تأخير', sub: dur(t.lateness) + ' − سماح ' + fmt(grace) + ' د = ' + dur(lateMin), v:ded, sign:-1 });
      total -= ded;
    } else { missing.push('خصم ساعة التأخير'); lines.push({ l:'تأخير', sub: dur(t.lateness)+' — محتاج خصم الساعة', v:null, sign:-1 }); }
  }
  if(t.permission){
    if(permRate !== null){
      const ded = t.permission/60 * permRate;
      lines.push({ l:'أذونات', sub: dur(t.permission) + ' × ' + fmt(permRate), v:ded, sign:-1 });
      total -= ded;
    } else { missing.push('خصم ساعة الإذن'); lines.push({ l:'أذونات', sub: dur(t.permission)+' — محتاج خصم ساعة الإذن', v:null, sign:-1 }); }
  }
  if(t.absence){
    if(ab.rate !== null){
      const ded = t.absence * ab.rate;
      lines.push({ l:'غياب', sub: fmt(t.absence) + ' يوم × ' + fmt2(ab.rate), note: ab.note, v:ded, sign:-1 });
      total -= ded;
    } else {
      missing.push('المرتب الأساسي');
      lines.push({ l:'غياب', sub: fmt(t.absence)+' يوم — الخصم بيتحسب لما المرتب يتحدد', v:null, sign:-1 });
    }
  }
  if(t.deduction){
    lines.push({ l:'خصومات', v:t.deduction, sign:-1 });
    total -= t.deduction;
  }
  if(s.insurance_on){
    const ib = num(s.insurance_base) || base || 0;
    const ins = s.insurance_mode === 'manual' ? (num(s.insurance_manual)||0) : ib * (num(s.insurance_rate)||0)/100;
    if(ins){ lines.push({ l:'تأمينات', sub: s.insurance_mode==='manual' ? 'مبلغ يدوي' : (fmt(num(s.insurance_rate)||0)+'% من '+fmt(ib)), v:ins, sign:-1 }); total -= ins; }
  }
  if(s.tax_on){
    const tax = num(s.tax_manual)||0;
    if(tax){ lines.push({ l:'ضريبة', sub:'مبلغ يدوي', v:tax, sign:-1 }); total -= tax; }
  }
  return { y, m, lines, net: total, missing, pending: t.pending, pendingN: t.pendingN, t, base, absenceRate: ab };
}
/* ===== icons + shared bits ===== */
const I = {
  wallet:'<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H18a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8.5Z"/><path d="M3 9h13.5"/><circle cx="17" cy="13.5" r="1.2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 9.5h17M8 3.5v3M16 3.5v3"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 14.5a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.3a1.9 1.9 0 1 1-3.8 0v-.2a1.6 1.6 0 0 0-2.8-1.1l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.6 1.6 0 0 0-1.1-2.7h-.2a1.9 1.9 0 1 1 0-3.8h.3a1.6 1.6 0 0 0 1.1-2.8l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5v-.3a1.9 1.9 0 1 1 3.8 0v.2a1.6 1.6 0 0 0 2.7 1.1l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.3a1.9 1.9 0 1 1 0 3.8h-.2a1.6 1.6 0 0 0-1.5 1Z"/>',
  chart:'<path d="M4 19.5V14M9.3 19.5V9.5M14.7 19.5V12M20 19.5V6"/>',
  trash:'<path d="M4.5 7h15M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7M6.5 7l.8 11.2A2 2 0 0 0 9.3 20h5.4a2 2 0 0 0 2-1.8L17.5 7"/>',
  chevR:'<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  chevL:'<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  car:'<path d="M4 16.5V13l1.8-4.2A2 2 0 0 1 7.6 7.5h8.8a2 2 0 0 1 1.8 1.3L20 13v3.5"/><path d="M4 16.5h16"/><circle cx="7.5" cy="17.5" r="1.6"/><circle cx="16.5" cy="17.5" r="1.6"/>',
  cart:'<circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/><path d="M3 4h2.2l2.4 11.2h10.6L20 7.5H6.2"/>',
  gift:'<path d="M4 11.5h16V19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7.5Z"/><path d="M3 8h18v3.5H3zM12 8v13"/><path d="M12 8S10.8 3.5 8.6 3.5A2.1 2.1 0 0 0 8.6 7.7M12 8s1.2-4.5 3.4-4.5a2.1 2.1 0 0 1 0 4.2"/>',
  alert:'<path d="M12 4.5 21 19.5H3L12 4.5Z"/><path d="M12 10v4M12 17h.01"/>',
  check:'<path d="M5 12.5 10 17.5 19.5 7"/>',
  down:'<path d="M12 4v12M7 11.5l5 5 5-5M4.5 20h15"/>',
  up:'<path d="M12 20V8M7 12.5l5-5 5 5M4.5 4h15"/>',
  clockOut:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bag:'<rect x="4" y="7.5" width="16" height="12.5" rx="3"/><path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5"/>',
  home:'<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-8.5Z"/>',
  bank:'<path d="M4 9.5 12 4l8 5.5"/><path d="M6 10v8M10 10v8M14 10v8M18 10v8M3.5 20.5h17"/>',
  scale:'<path d="M12 4v16M7 20h10"/><path d="M12 6 5 9M12 6l7 3"/><path d="M5 9a3 3 0 0 0 6 0M13 9a3 3 0 0 0 6 0"/>'
};
function ic(name, size){
  const s = size || 22;
  return '<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+I[name]+'</svg>';
}
function toast(msg, warn){
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast' + (warn ? ' warn' : '');
  el.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(()=>{ el.hidden = true; }, 2600);
}
function monthNum(){ return UI.y*100 + UI.m; }
function shiftMonth(delta){
  let m = UI.m + delta, y = UI.y;
  if(m < 1){ m = 12; y--; } if(m > 12){ m = 1; y++; }
  UI.y = y; UI.m = m;
  render();
}
function entryIcon(t){
  switch(t){
    case T.EXPENSE: return {n:'cart', c:'r'};
    case T.INCOME: return {n:'wallet', c:'g'};
    case T.BONUS: return {n:'gift', c:'g'};
    case T.DEDUCTION: return {n:'alert', c:'r'};
    case T.LATENESS: return {n:'clock', c:'a'};
    case T.PERMISSION: return {n:'clockOut', c:'a'};
    case T.ABSENCE: return {n:'cal', c:'a'};
    case T.OVERTIME: return {n:'clock', c:'b'};
    case T.DAYOFF: return {n:'cal', c:'b'};
    case T.ADVANCE: return {n:'down', c:'a'};
    case T.CUSTODY: return {n:'bag', c:'a'};
    default: return {n:'wallet', c:'g'};
  }
}
function entryValueText(e){
  const v = Number(e.value||0);
  if(e.type === T.LATENESS || e.type === T.PERMISSION) return dur(v);
  if(e.type === T.OVERTIME) return fmt(v) + ' س';
  if(e.type === T.ABSENCE || e.type === T.DAYOFF) return fmt(v) + ' يوم';
  return fmt(v) + ' ج';
}
function entrySignClass(e){
  if(e.type === T.EXPENSE || e.type === T.DEDUCTION || e.type === T.LATENESS || e.type === T.PERMISSION) return 'neg';
  if(e.type === T.ADVANCE || e.type === T.CUSTODY) return '';
  return 'pos';
}
/* ===== screens: الشهر + الأيام ===== */
function renderTop(){
  return '<div class="brand"><div class="brand-mark"><span><i></i><i></i><i></i></span></div>'+
    '<div><div class="brand-name">مرتبي</div><div class="brand-sub">مرتبك محسوب قبل ما تقبضه</div></div></div>'+
    '<button class="iconbtn" data-act="go" data-tab="settings" aria-label="الإعدادات">'+ic('gear',20)+'</button>';
}
function renderMonthbar(){
  return '<div class="monthbar"><span class="lbl">الشهر</span>'+
    '<div class="month-pick">'+
      '<button class="iconbtn" data-act="shiftMonth" data-d="-1" aria-label="الشهر اللي فات">'+ic('chevR',18)+'</button>'+
      '<b>'+monthLabel(UI.y,UI.m)+'</b>'+
      '<button class="iconbtn" data-act="shiftMonth" data-d="1" aria-label="الشهر اللي جاي">'+ic('chevL',18)+'</button>'+
    '</div></div>';
}
function renderTabbar(){
  const tabs = [
    ['month','الشهر','wallet'], ['day','اليوم','clock'], ['days','الأيام','cal'],
    ['pay','الحساب','chart'], ['settings','الإعدادات','gear']
  ];
  return tabs.map(([id,label,icon])=>
    '<button class="tab'+(UI.tab===id?' on':'')+'" data-act="go" data-tab="'+id+'">'+
    '<span class="tic">'+ic(icon,21)+'</span><span>'+label+'</span></button>').join('');
}

function renderMonth(){
  const p = payMonth(UI.y, UI.m);
  const t = p.t;
  const wd = workingDays(UI.y, UI.m);
  const entitle = (p.base||0) + (t.overtime*num(S.settings.overtime_per_hour)||0) + (t.dayoff*num(S.settings.dayoff_per_day)||0) + t.bonus;
  const deductions = entitle - p.net;
  const spend = t.expense;
  const remaining = p.net - spend;
  const ratio = p.net > 0 ? Math.min(100, Math.max(0, spend / p.net * 100)) : 0;
  const chips = [];
  if(t.overtime) chips.push(['أوفر تايم', fmt(t.overtime)+' س', 'clock']);
  if(t.absence) chips.push(['غياب', fmt(t.absence)+' يوم', 'cal']);
  if(t.lateness) chips.push(['تأخير', dur(t.lateness), 'clock']);
  if(t.permission) chips.push(['أذونات', dur(t.permission), 'clockOut']);
  if(t.bonus) chips.push(['بونص', fmt2(t.bonus)+' ج', 'gift']);
  if(t.pending) chips.push(['بونص معلّق', fmt2(t.pending)+' ج', 'gift']);
  if(t.advance) chips.push(['سلفة', fmt2(t.advance)+' ج', 'down']);
  if(t.custody) chips.push(['عهدة', fmt2(t.custody)+' ج', 'bag']);

  let h = '';
  if(S.demo) h += '<div class="demo">'+ic('alert',16)+'<span>دي بيانات تجربة عشان تشوف الشكل — امسحها وابدأ ببياناتك.</span><button data-act="clearDemo">امسح</button></div>';

  h += '<section class="hero">'+
    '<div class="hero-top"><span class="hero-label">الصافي المتوقع</span>'+
      '<span class="hero-pill'+(p.missing.length?' warn':'')+'">'+(p.missing.length? 'محتاج '+p.missing.length+' بيانات' : 'الحساب كامل')+'</span></div>'+
    '<div class="hero-value"><span class="num">'+fmt2(p.net)+'</span><span class="cur">ج.م</span></div>'+
    '<div class="hero-sub">'+monthLabel(UI.y,UI.m)+' · '+wd+' يوم عمل · بعد الخصومات</div>'+
    '<div class="hero-bar"><i style="width:'+ratio.toFixed(1)+'%"></i></div>'+
    '<div class="hero-foot"><span>المصاريف '+fmt2(spend)+' ج</span><span>المتبقي '+fmt2(remaining)+' ج</span></div>'+
  '</section>';

  h += '<div class="tiles">'+
    '<div class="tile"><div class="k"><span class="dot g"></span>المستحق</div><div class="v num">'+fmt(entitle)+'</div></div>'+
    '<div class="tile"><div class="k"><span class="dot r"></span>الخصومات</div><div class="v num neg">'+fmt2(deductions)+'</div></div>'+
    '<div class="tile"><div class="k"><span class="dot a"></span>المصاريف</div><div class="v num">'+fmt(spend)+'</div></div>'+
  '</div>';

  if(num(S.settings.net_alert) !== null && p.net < num(S.settings.net_alert)){
    h += '<div class="sec"><div class="warnbox">'+ic('alert',18)+'<div><b>الصافي قل عن الحد اللي حددته.</b><br>الصافي '+fmt2(p.net)+' ج وأنت حاطط حد '+fmt(num(S.settings.net_alert))+' ج.</div></div></div>';
  }
  if(p.missing.length){
    h += '<div class="sec"><div class="warnbox">'+ic('alert',18)+'<div><b>ناقص تحدد:</b> '+p.missing.join('، ')+'.<br><button class="btn sm ghost" style="margin-top:8px" data-act="go" data-tab="settings">افتح الإعدادات</button></div></div></div>';
  }

  if(chips.length){
    h += '<div class="sec"><div class="chips">'+chips.map(c=>
      '<span class="chip">'+ic(c[2],15)+'<span>'+c[0]+'</span><b class="num">'+c[1]+'</b></span>').join('')+'</div></div>';
  }

  if(spend > 0){
    const parts = [['البيت',t.home,'#0B3D2C'],['الشغل',t.work,'#186B4C'],['مأمورية',t.errand,'#A96A0B'],['أخرى',t.other,'#8B968F']].filter(x=>x[1]>0);
    h += '<div class="sec"><div class="sec-head"><h2>المصاريف راحت فين</h2><span class="num" style="font-size:12.5px;color:var(--muted)">'+fmt2(spend)+' ج</span></div><div class="card" style="padding:14px">'+
      parts.map(x=>'<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px"><span>'+x[0]+'</span><span class="num">'+fmt2(x[1])+' ج</span></div><div style="height:6px;border-radius:99px;background:#F0EDE4;overflow:hidden"><i style="display:block;height:100%;width:'+(x[1]/spend*100).toFixed(1)+'%;background:'+x[2]+';border-radius:99px"></i></div></div>').join('')+
      '</div></div>';
  }

  const recent = monthEntries(UI.y, UI.m).slice(0,6);
  h += '<div class="sec"><div class="sec-head"><h2>آخر الحركات</h2><button data-act="go" data-tab="day">افتح اليوم</button></div>';
  if(recent.length){
    h += '<div class="card rows">'+recent.map(r=>{
      const e = r.e, eic = entryIcon(e.type);
      return '<div class="row"><span class="ico '+eic.c+'">'+ic(eic.n,18)+'</span>'+
        '<span class="txt"><span class="t1">'+LABELS[e.type]+(e.note?' — '+esc(e.note):'')+'</span><span class="t2">'+dayLabel(r.k)+'</span></span>'+
        '<span class="amt num '+entrySignClass(e)+'">'+entryValueText(e)+'</span></div>';
    }).join('')+'</div>';
  } else {
    h += '<div class="card"><div class="empty"><div class="em">'+ic('wallet',24)+'</div>مفيش حاجة متسجلة الشهر ده.</div></div>';
  }
  h += '</div>';

  h += '<div class="sec"><button class="btn" data-act="go" data-tab="pay">افتح حساب الشهر</button></div>';
  return h;
}

function monthEntries(y,m){
  const [a,b] = monthBounds(y,m);
  const out = [];
  const d = new Date(a);
  while(d <= b){
    const k = keyOf(d);
    for(const e of dayEntries(k)) out.push({k, e});
    d.setDate(d.getDate()+1);
  }
  return out.sort((x,y)=> (y.e.at||0) - (x.e.at||0));
}

function renderDays(){
  const [a,b] = monthBounds(UI.y,UI.m);
  const first = a.getDay(); // 0=Sun
  const offset = (first + 1) % 7; // Saturday-first
  const days = b.getDate();
  const todayK = todayKey();
  let cells = '';
  for(let i=0;i<offset;i++) cells += '<div class="cell mut"></div>';
  for(let d=1; d<=days; d++){
    const k = keyOf(new Date(UI.y, UI.m-1, d));
    const info = S.days[k];
    const dt = info ? dayTotals(k) : null;
    const dots = [];
    if(info){
      if(dt.absence || info.nature === 'absent') dots.push('#8B968F');
      if(dt.income || dt.bonus || dt.pending) dots.push('#186B4C');
      if(dt.expense) dots.push('#AE2B22');
      if(dt.overtime || dt.dayoff) dots.push('#1F5D8C');
    }
    const wd = new Date(UI.y,UI.m-1,d).getDay();
    const cls = ['cell'];
    if(wd === 5) cls.push('fri');
    if(k === todayK) cls.push('today');
    if(k === UI.day) cls.push('sel');
    if(info && info.entries && info.entries.length) cls.push('has');
    cells += '<button class="'+cls.join(' ')+'" data-act="pickDay" data-k="'+k+'">'+d+
      (dots.length? '<span class="dots">'+dots.slice(0,3).map(c=>'<i style="background:'+c+'"></i>').join('')+'</span>' : '')+'</button>';
  }

  const wd0 = dateOf(UI.day);
  const [ws,we] = weekBounds(wd0);
  const fri = new Date(we.getFullYear(), we.getMonth(), we.getDate()+1);
  const wt = rangeTotals(ws,we);
  const ft = dayTotals(keyOf(fri));
  const hasFri = dayEntries(keyOf(fri)).length > 0;

  return '<div class="sec-head" style="margin-top:6px"><h2>'+monthLabel(UI.y,UI.m)+'</h2><span class="num" style="font-size:12.5px;color:var(--muted)">'+workingDays(UI.y,UI.m)+' يوم عمل</span></div>'+
  '<div class="cal"><div class="cal-head">'+['السبت','الأحد','الاتنين','التلات','الأربع','الخميس','الجمعة'].map(x=>'<span>'+x+'</span>').join('')+'</div>'+
  '<div class="cal-grid">'+cells+'</div></div>'+
  '<div class="legend"><span><i class="dot g"></i>دخل</span><span><i class="dot r"></i>مصاريف</span><span><i class="dot" style="background:#1F5D8C"></i>أوفر تايم</span><span><i class="dot" style="background:#8B968F"></i>غياب</span><span>الجمعة راحة</span></div>'+

  '<div class="sec"><div class="sec-head"><h2>الأسبوع (السبت–الخميس)</h2><span class="num" style="font-size:12.5px;color:var(--muted)">'+ws.getDate()+'/'+(ws.getMonth()+1)+' – '+we.getDate()+'/'+(we.getMonth()+1)+'</span></div>'+
    '<div class="strip"><div><div class="k">خرج</div><div class="v num">'+fmt(wt.expense)+'</div></div>'+
    '<div><div class="k">دخل</div><div class="v num">'+fmt(wt.income + wt.bonus)+'</div></div>'+
    '<div><div class="k">الفرق</div><div class="v num '+(wt.income+wt.bonus-wt.expense<0?'neg':'')+'">'+fmt(wt.income+wt.bonus-wt.expense)+'</div></div></div>'+
    (hasFri ? '<div class="card" style="margin-top:10px"><div class="row"><span class="ico b">'+ic('cal',18)+'</span><span class="txt"><span class="t1">الجمعة '+fri.getDate()+'/'+(fri.getMonth()+1)+'</span><span class="t2">برا إجمالي الأسبوع</span></span><span class="amt num neg">'+fmt2(ft.expense)+' ج</span></div></div>' : '<div class="hero-sub" style="color:var(--muted);margin-top:10px;font-size:12px">الجمعة بتتحسب لوحدها، برا إجمالي الأسبوع.</div>')+
  '</div>'+
  '<div class="sec"><div class="sec-head"><h2>إجمالي الشهر</h2><span class="num" style="font-size:12.5px;color:var(--muted)">'+monthLabel(UI.y,UI.m)+'</span></div>'+
    '<div class="strip"><div><div class="k">خرج</div><div class="v num">'+fmt(monthTotals(UI.y,UI.m).expense)+'</div></div>'+
    '<div><div class="k">دخل</div><div class="v num">'+fmt(monthTotals(UI.y,UI.m).income+monthTotals(UI.y,UI.m).bonus)+'</div></div>'+
    '<div><div class="k">غياب</div><div class="v num">'+fmt(monthTotals(UI.y,UI.m).absence)+' يوم</div></div></div>'+
    '<div class="hero-sub" style="color:var(--muted);margin-top:10px;font-size:12px">اضغط على أي يوم تشوف تفاصيله وتضيف عليه.</div></div>';
}
/* ===== screen: اليوم + شيت الإضافة ===== */
LABELS.gratuity = 'إكرامية'; LABELS.meal = 'بونص وجبة';
UNITS.gratuity = 'money'; UNITS.meal = 'money';

const ADD_MAIN = [
  [T.EXPENSE,'مصروف','cart','r'], [T.INCOME,'دخل','wallet','g'], [T.BONUS,'بونص','gift','g'], [T.OVERTIME,'أوفر تايم','clock','b'],
  [T.LATENESS,'تأخير','clock','a'], [T.PERMISSION,'إذن','clockOut','a'], [T.DEDUCTION,'جزاء','alert','r'], [T.ADVANCE,'سلفة','down','a']
];
const ADD_MORE = [
  [T.DAYOFF,'يوم إجازة','cal','b'], [T.ABSENCE,'غياب','cal','a'], [T.CUSTODY,'عهدة','bag','a'], ['gratuity','إكرامية','gift','g']
];

function renderDay(){
  const k = UI.day;
  const info = dayInfo(k);
  const t = dayTotals(k);
  const entries = dayEntries(k).slice().sort((a,b)=>(a.at||0)-(b.at||0));
  const isToday = k === todayKey();
  const nature = info.nature || 'work';
  const shift = S.settings.shift_start;
  const arrival = info.arrival || '';
  let lateMin = null;
  if(shift && arrival){
    const [sh,sm] = shift.split(':').map(Number), [ah,am] = arrival.split(':').map(Number);
    lateMin = Math.max(0, (ah*60+am) - (sh*60+sm));
  }

  let h = '<div class="daynav">'+
    '<button class="iconbtn" data-act="shiftDay" data-d="-1" aria-label="اليوم اللي فات">'+ic('chevR',20)+'</button>'+
    '<div class="d"><div class="d1">'+dayLabel(k)+'</div><div class="d2">'+(isToday?'النهاردة':monthLabel(UI.y,UI.m))+'</div></div>'+
    '<button class="iconbtn" data-act="shiftDay" data-d="1" aria-label="اليوم اللي جاي">'+ic('chevL',20)+'</button></div>';

  h += '<div class="seg">'+['work','leave','absent','home'].map(n=>
    '<button class="'+(nature===n?'sel':'')+'" data-act="nature" data-n="'+n+'">'+NATURE[n]+'</button>').join('')+'</div>';

  h += '<div class="sec"><div class="card"><div class="field"><div class="fl"><b>وقت الوصول</b><small>'+
    (shift ? 'بداية الشغل '+shift+' · سماح '+fmt(num(S.settings.grace_minutes)||0)+' دقيقة' : 'حدد بداية الشغل من الإعدادات عشان التأخير يتحسب لوحده')+
    '</small></div><input type="time" id="arrival" value="'+arrival+'" data-act="arrival"></div>'+
    (lateMin !== null ? '<div class="pay-line"><span class="l">التأخير المحسوب<small>'+(lateMin>num(S.settings.grace_minutes)?'بعد السماح: '+dur(Math.max(0,lateMin-(num(S.settings.grace_minutes)||0))):'داخل السماح')+'</small></span><span class="v num">'+dur(lateMin)+'</span></div>' : '')+
    '</div></div>';

  h += '<div class="sec"><div class="sec-head"><h2>سجّل حركة</h2><span class="num" style="font-size:12px;color:var(--muted)">بضغطة</span></div>'+
    '<div class="addgrid">'+ADD_MAIN.map(a=>'<button class="addbtn '+a[3]+'" data-act="add" data-t="'+a[0]+'"><span class="ic">'+ic(a[2],18)+'</span>'+a[1]+'</button>').join('')+'</div>'+
    '<div class="addgrid" style="margin-top:9px">'+ADD_MORE.map(a=>'<button class="addbtn '+a[3]+'" data-act="add" data-t="'+a[0]+'"><span class="ic">'+ic(a[2],18)+'</span>'+a[1]+'</button>').join('')+'</div></div>';

  h += '<div class="sec"><div class="sec-head"><h2>حركات اليوم</h2><span class="num" style="font-size:12px;color:var(--muted)">'+entries.length+' حركة</span></div>';
  if(entries.length){
    h += '<div class="card rows">'+entries.map(e=>{
      const eic = entryIcon(e.type);
      const sub = [e.cat && e.type===T.EXPENSE ? CATS[e.cat] : '', e.errand ? 'مأمورية: '+e.errand : '', e.pending ? 'معلّق' : '', e.note||''].filter(Boolean).join(' · ');
      return '<div class="row"><span class="ico '+eic.c+'">'+ic(eic.n,18)+'</span>'+
        '<span class="txt"><span class="t1">'+LABELS[e.type]+(e.pending?' ⏳':'')+'</span>'+(sub?'<span class="t2">'+esc(sub)+'</span>':'')+'</span>'+
        '<span class="amt num '+entrySignClass(e)+'">'+entryValueText(e)+'</span>'+
        '<button class="del" data-act="del" data-id="'+e.id+'" aria-label="امسح">'+ic('trash',17)+'</button></div>';
    }).join('')+'</div>';
  } else {
    h += '<div class="card"><div class="empty"><div class="em">'+ic('plus',22)+'</div>لسه مفيش حاجة النهاردة.<br>ابدأ بمصروف أو مواصلات.</div></div>';
  }
  h += '</div>';

  h += '<div class="sec"><div class="strip"><div><div class="k">خرج</div><div class="v num">'+fmt(t.expense)+'</div></div>'+
    '<div><div class="k">دخل</div><div class="v num">'+fmt(t.income+t.bonus)+'</div></div>'+
    '<div><div class="k">الفرق</div><div class="v num '+(t.income+t.bonus-t.expense<0?'neg':'')+'">'+fmt(t.income+t.bonus-t.expense)+'</div></div></div>'+
    (t.pending?'<div class="hero-sub" style="color:var(--amber);margin-top:8px;font-size:12px">⏳ بونص معلّق '+fmt2(t.pending)+' ج — مش داخل الدخل لحد ما تأكد استلامه.</div>':'')+
    (t.absence?'<div class="hero-sub" style="color:var(--muted);margin-top:8px;font-size:12px">غياب '+fmt(t.absence)+' يوم'+(dateOf(k).getDay()===6?' (السبت بيتحسب يومين)':'')+'.</div>':'')+
  '</div>';
  return h;
}

/* ---------- sheet ---------- */
const QUICK = [10,20,50,100,200,500];
function openSheet(type){
  const k = UI.day;
  const meta = {
    expense:['مصروف جديد','اكتب المبلغ والوصف — التصنيف بيتحدد لوحده'],
    income:['دخل جديد','فلوس دخلت النهاردة'],
    bonus:['بونص','مستلم ولا معلّق؟ المعلّق مش بيتحسب في الدخل'],
    gratuity:['إكرامية','دخل إضافي من مأمورية'],
    meal:['بونص وجبة','بدل وجبة من الشغل'],
    overtime:['أوفر تايم','اكتب من كام لـ كام وهو بيحسب الساعات'],
    lateness:['تأخير','كام دقيقة اتأخرت؟'],
    permission:['إذن','كام دقيقة إذن؟'],
    absence:['غياب','نص يوم = 0.5'],
    dayoff:['عمل يوم إجازة','يوم أو نص يوم'],
    deduction:['جزاء أو خصم','لو عملت حاجة غلط'],
    advance:['سلفة','مش مصروف ولا دخل'],
    custody:['عهدة','فلوس معاك مش بتاعتك']
  }[type] || ['حركة',''];
  const isMoney = ['expense','income','bonus','gratuity','meal','deduction','advance','custody'].includes(type);
  const unit = type==='overtime'?'ساعة':(type==='lateness'||type==='permission')?'دقيقة':(type==='absence'||type==='dayoff')?'يوم':'ج.م';

  let f = '<div class="grab"></div><h3>'+meta[0]+'</h3><p class="hint">'+meta[1]+'</p>';
  if(isMoney){
    f += '<div class="amount-input"><input id="f_value" inputmode="decimal" placeholder="0" autocomplete="off"><span class="u">'+unit+'</span></div>';
    f += '<div class="quick">'+QUICK.map(q=>'<button data-act="quick" data-v="'+q+'">'+q+'</button>').join('')+'</div>';
    f += '<label class="fl2">الوصف</label><input class="txt" id="f_note" placeholder="مثال: مواصلات، بقالة، تاكسي" autocomplete="off">';
    if(type==='expense'){
      f += '<label class="fl2">التصنيف</label><div class="cats" id="f_cats">'+
        Object.entries(CATS).map(([c,l])=>'<button data-act="cat" data-c="'+c+'">'+l+'</button>').join('')+'</div>';
      f += '<label class="fl2">اتجاه المشوار (لو مواصلات)</label><div class="cats" id="f_dir">'+
        '<button data-act="dir" data-d="out">رايح</button><button data-act="dir" data-d="back">مروح</button><button data-act="dir" data-d="" class="sel">مش مواصلات</button></div>';
    }
  } else if(type==='overtime'){
    f += '<div class="two"><div><label class="fl2">من</label><input class="txt" type="time" id="f_from" value="17:30"></div>'+
      '<div><label class="fl2">لـ</label><input class="txt" type="time" id="f_to" value="20:00"></div></div>';
    f += '<div class="amount-input"><input id="f_value" inputmode="decimal" placeholder="2.5"><span class="u">ساعة</span></div>';
    f += '<div class="quick">'+[1,1.5,2,2.5,3].map(q=>'<button data-act="quick" data-v="'+q+'">'+q+' س</button>').join('')+'</div>';
    f += '<label class="fl2">الوصف</label><input class="txt" id="f_note" placeholder="شغل بعد المواعيد" autocomplete="off">';
  } else {
    f += '<div class="amount-input"><input id="f_value" inputmode="decimal" placeholder="0"><span class="u">'+unit+'</span></div>';
    f += '<div class="quick">'+[0.5,1,2,15,30,60].map(q=>'<button data-act="quick" data-v="'+q+'">'+q+'</button>').join('')+'</div>';
    f += '<label class="fl2">الوصف</label><input class="txt" id="f_note" placeholder="اختياري" autocomplete="off">';
  }
  if(['expense','income','bonus','gratuity','meal'].includes(type)){
    const names = [...new Set(dayEntries(k).map(e=>e.errand).filter(Boolean))];
    f += '<label class="fl2">مأمورية (اختياري)</label><input class="txt" id="f_errand" list="errands" placeholder="اسم المأمورية" autocomplete="off">'+
      (names.length?'<datalist id="errands">'+names.map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist>':'');
    if(type==='bonus') f += '<div class="field" style="padding:0 2px 14px"><div class="fl"><b>البونص معلّق</b><small>مستلمتوش لسه — مش هيدخل الدخل</small></div><div class="switch" id="f_pending" data-act="togglePending"><i></i></div></div>';
  }
  f += '<button class="btn" data-act="save" data-t="'+type+'">سجّل</button>';
  f += '<div style="height:10px"></div><button class="btn ghost sm" data-act="closeSheet">إلغاء</button>';
  showSheet(f);
  setTimeout(()=>{ const el = document.getElementById('f_value'); if(el) el.focus(); }, 120);
}
function showSheet(html){
  const sheet = document.getElementById('sheet');
  sheet.innerHTML = html;
  sheet.hidden = false;
  document.getElementById('scrim').hidden = false;
  document.body.style.overflow = 'hidden';
  sheet._sel = { cat:null, dir:'', pending:false };
  document.body.classList.add('sheet-open');
}
function closeSheet(){
  document.body.classList.remove('sheet-open');
  document.getElementById('sheet').hidden = true;
  document.getElementById('scrim').hidden = true;
  document.body.style.overflow = '';
}
/* ===== screens: الحساب + الإعدادات ===== */
function renderPay(){
  const p = payMonth(UI.y, UI.m);
  const wd = workingDays(UI.y, UI.m);
  let h = '<div class="sec-head" style="margin-top:6px"><h2>حساب شهر '+UI.m+'/'+UI.y+'</h2><span class="num" style="font-size:12.5px;color:var(--muted)">'+wd+' يوم عمل</span></div>';

  h += '<div class="card">';
  h += '<div class="pay-line" style="background:#FBFAF6"><span class="l"><b>'+monthLabel(UI.y,UI.m)+'</b></span><span class="v num" style="color:var(--muted);font-size:12px">ج.م</span></div>';
  for(const ln of p.lines){
    if(!ln.v && ln.v !== 0) {
      h += '<div class="pay-line"><span class="l">'+ln.l+(ln.sub?'<small>'+esc(ln.sub)+'</small>':'')+'</span><span class="v" style="color:var(--amber);font-size:12px">—</span></div>';
      continue;
    }
    if(!ln.v) continue;
    h += '<div class="pay-line"><span class="l">'+ln.l+(ln.sub?'<small>'+esc(ln.sub)+'</small>':'')+(ln.note?'<small style="color:#8A7A4E">'+esc(ln.note)+'</small>':'')+'</span>'+
      '<span class="v num '+(ln.sign>0?'pos':'neg')+'">'+(ln.sign>0?'+':'−')+fmt2(ln.v)+'</span></div>';
  }
  h += '<div class="pay-total"><span class="l">الصافي المتوقع</span><span class="v num">'+fmt2(p.net)+' <span style="font-size:13px;font-weight:500">ج.م</span></span></div>';
  h += '</div>';

  if(p.pending){
    h += '<div class="sec"><div class="warnbox">'+ic('gift',18)+'<div><b>بونص معلّق '+fmt2(p.pending)+' ج</b> ('+p.pendingN+') — مش داخل الصافي لحد ما تأكد استلامه.</div></div></div>';
  }
  if(p.missing.length){
    h += '<div class="sec"><div class="warnbox">'+ic('alert',18)+'<div><b>ناقص تحدد:</b> '+p.missing.join('، ')+'.<br>الحساب بيسيبها فاضية بدل ما يخترع رقم.</div></div></div>';
  }
  if(p.absenceRate && p.absenceRate.note){
    h += '<div class="sec"><div class="card"><div class="pay-line"><span class="l">طريقة حساب يوم الغياب<small>'+esc(p.absenceRate.note)+'</small></span><span class="v num">'+fmt2(p.absenceRate.rate)+'</span></div></div></div>';
  }

  h += '<div class="sec noprint"><button class="btn" data-act="print">'+ic('down',19)+' نزّل الشهر PDF</button>'+
    '<div class="hero-sub" style="color:var(--muted);margin-top:8px;font-size:11.5px;text-align:center">هيفتح نافذة الطباعة — اختار «حفظ كـ PDF».</div></div>';

  /* day by day */
  const [a,b] = monthBounds(UI.y,UI.m);
  const rows = [];
  const d = new Date(a);
  while(d <= b){
    const k = keyOf(d);
    const dt = dayTotals(k);
    if(dayEntries(k).length || dt.absence){
      rows.push('<div class="row"><span class="ico">'+ic('cal',17)+'</span><span class="txt"><span class="t1">'+dayLabel(k)+'</span>'+
        '<span class="t2">خرج '+fmt(dt.expense)+' · دخل '+fmt(dt.income+dt.bonus)+(dt.absence?' · غياب '+fmt(dt.absence)+' يوم':'')+'</span></span>'+
        '<span class="amt num">'+fmt(dt.income+dt.bonus-dt.expense)+'</span></div>');
    }
    d.setDate(d.getDate()+1);
  }
  h += '<div class="sec" style="break-before:page"><div class="sec-head"><h2>يوم بيوم</h2><span class="num" style="font-size:12px;color:var(--muted)">'+rows.length+' يوم</span></div>'+
    (rows.length?'<div class="card rows">'+rows.join('')+'</div>':'<div class="card"><div class="empty">مفيش أيام متسجلة الشهر ده.</div></div>')+'</div>';
  return h;
}

function fieldNum(key, label, hint, placeholder){
  const v = S.settings[key];
  return '<div class="field"><div class="fl"><b>'+label+'</b>'+(hint?'<small>'+hint+'</small>':'')+'</div>'+
    '<input type="number" inputmode="decimal" data-key="'+key+'" value="'+(v===null||v===undefined?'':v)+'" placeholder="'+(placeholder||'—')+'"></div>';
}
function fieldTime(key, label, hint){
  return '<div class="field"><div class="fl"><b>'+label+'</b>'+(hint?'<small>'+hint+'</small>':'')+'</div>'+
    '<input type="time" data-key="'+key+'" value="'+(S.settings[key]||'')+'"></div>';
}
function fieldSwitch(key, label, hint){
  return '<div class="field"><div class="fl"><b>'+label+'</b>'+(hint?'<small>'+hint+'</small>':'')+'</div>'+
    '<div class="switch'+(S.settings[key]?' on':'')+'" data-act="toggle" data-key="'+key+'"><i></i></div></div>';
}
function renderSettings(){
  const wd = workingDays(UI.y,UI.m);
  const auto = (num(S.settings.base_salary)||0)/wd;
  let h = '<div class="sec-head" style="margin-top:6px"><h2>الإعدادات</h2><span style="font-size:12px;color:var(--muted)">كل رقم بيتعدل</span></div>';

  h += '<div class="group-label">المرتب والوقت</div><div class="card">'+
    fieldNum('base_salary','المرتب الأساسي','الرقم اللي كل حاجة بتتحسب منه')+
    fieldTime('shift_start','بداية الشغل','عشان التأخير يتحسب لوحده')+
    fieldTime('overtime_start','بداية الأوفر تايم','بعد الوقت ده الساعات بتتحسب')+
    fieldNum('grace_minutes','سماح التأخير','دقايق قبل ما التأخير يتحسب')+
    '</div>';

  h += '<div class="group-label">المعدلات</div><div class="card">'+
    fieldNum('lateness_per_hour','خصم ساعة التأخير','فاضي = بيقولك محتاج الرقم بدل ما يخترع')+
    fieldNum('permission_per_hour','خصم ساعة الإذن','كل دقيقة إذن بتتحسب')+
    fieldNum('absence_per_day','خصم يوم الغياب','فاضي = المرتب ÷ '+wd+' يوم = '+fmt2(auto))+
    fieldNum('overtime_per_hour','أجر ساعة الأوفر تايم','')+
    fieldNum('dayoff_per_day','أجر يوم الأجازة','لو نزلت شغل في يوم راحتك')+
    '</div>';

  h += '<div class="group-label">إضافات (مقفولة زي البوت)</div><div class="card">'+
    fieldSwitch('insurance_on','تأمينات','لو مفيش تأمين سيبها مقفولة')+
    (S.settings.insurance_on ? '<div class="field"><div class="fl"><b>طريقة الحساب</b><small>نسبة من المرتب أو مبلغ ثابت</small></div>'+
      '<select class="txt" data-key="insurance_mode" style="width:120px;margin:0;height:42px"><option value="law"'+(S.settings.insurance_mode==='law'?' selected':'')+'>نسبة</option><option value="manual"'+(S.settings.insurance_mode==='manual'?' selected':'')+'>مبلغ</option></select></div>'+
      (S.settings.insurance_mode==='law' ? fieldNum('insurance_rate','النسبة %','الموظف عادة 11%') : fieldNum('insurance_manual','المبلغ','')) : '')+
    fieldSwitch('tax_on','ضريبة','')+
    (S.settings.tax_on ? fieldNum('tax_manual','مبلغ الضريبة','') : '')+
    fieldNum('net_alert','نبّهني لو الصافي قل عن','فاضي = مفيش تنبيه')+
    '</div>';

  h += '<div class="group-label">البيانات</div><div class="card">'+
    '<div class="row" data-act="export"><span class="ico">'+ic('up',18)+'</span><span class="txt"><span class="t1">احفظ نسخة من بياناتي</span><span class="t2">ملف JSON فيه كل حاجة</span></span>'+ic('chevL',18)+'</div>'+
    '<div class="row" data-act="import"><span class="ico">'+ic('down',18)+'</span><span class="txt"><span class="t1">رجّع نسخة محفوظة</span><span class="t2">من ملف JSON</span></span>'+ic('chevL',18)+'</div>'+
    '<div class="row" data-act="clearDemo"><span class="ico a">'+ic('trash',18)+'</span><span class="txt"><span class="t1">امسح بيانات التجربة</span><span class="t2">يسيب إعداداتك زي ما هي</span></span>'+ic('chevL',18)+'</div>'+
    '</div>';

  h += '<div class="sec"><div class="hero-sub" style="color:var(--muted);font-size:11.5px;text-align:center;line-height:1.7">مرتبي 1.0 · البيانات محفوظة على تليفونك بس<br>مفيش سيرفر ومفيش حساب — يشتغل من غير نت</div></div>';
  h += '<input type="file" id="importFile" accept="application/json" hidden>';
  return h;
}
/* ===== app: state, events, init ===== */
const UI = { tab:'month', y:new Date().getFullYear(), m:new Date().getMonth()+1, day:todayKey() };

const CLASSIFY = {
  work: ['شغل','الشغل','مواصلات','بنزين','تاكسي','ميكروباص','اتوبيس','مشوار','مشاوير','ماموريه','مأمورية','مهمه','اوبر','كريم','مكتب','اجتماع','توك توك','قطر','مترو','باركنج','شحن'],
  home: ['بيت','البيت','اكل','عشا','غدا','فطار','قهوه','سوبر ماركت','سوبرماركت','خضار','فاكهه','لبس','هدوم','دوا','دواء','علاج','ايجار','كهربا','ميه','نت','غاز','غسيل','مطبخ','بقاله','لحمه','فراخ','سجاير','شاي','حلاق','صيدليه','مدرسه','كورس','موبايل']
};
function classify(note){
  const n = (note||'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي');
  for(const w of CLASSIFY.work) if(n.includes(w)) return 'work';
  for(const w of CLASSIFY.home) if(n.includes(w)) return 'home';
  return 'other';
}

function render(){
  document.getElementById('topbar').innerHTML = renderTop();
  const v = document.getElementById('view');
  let html = '';
  if(UI.tab === 'month'){ html = renderMonthbar() + renderMonth(); }
  else if(UI.tab === 'day'){ html = renderDay(); }
  else if(UI.tab === 'days'){ html = renderMonthbar() + renderDays(); }
  else if(UI.tab === 'pay'){ html = renderMonthbar() + renderPay(); }
  else if(UI.tab === 'settings'){ html = renderSettings(); }
  v.innerHTML = html;
  document.getElementById('tabbar').innerHTML = renderTabbar();
}

function go(tab){
  UI.tab = tab;
  try{ history.replaceState(null, '', '#'+tab); }catch(e){}
  if(tab === 'day' || tab === 'days'){
    const d = dateOf(UI.day);
    if(d.getFullYear() !== UI.y || d.getMonth()+1 !== UI.m){ UI.day = keyOf(new Date(UI.y, UI.m-1, 1)); }
  }
  render();
  window.scrollTo({top:0, behavior:'smooth'});
}

/* ---------- entries ---------- */
function addEntry(type, value, note, extra){
  const k = UI.day;
  const day = S.days[k] || (S.days[k] = {entries:[]});
  day.entries = day.entries || [];
  const dup = day.entries.some(e => e.type === type && Math.abs(Number(e.value) - Number(value)) < 0.005);
  if(dup){ toast('الرقم ده متسجل بالفعل النهاردة — اتأكد قبل ما تكرره', true); return false; }
  day.entries.push(Object.assign({ id:uid(), type, value:Number(value), unit:UNITS[type], note:note||'', at:Date.now() }, extra||{}));
  if(S.demo && S.demo !== 'kept') S.demo = S.demo;
  save(); render();
  toast('اتسجل ✓');
  return true;
}
function deleteEntry(id){
  const k = UI.day;
  const day = S.days[k]; if(!day) return;
  day.entries = (day.entries||[]).filter(e => e.id !== id);
  save(); render(); toast('اتمسح');
}

/* ---------- sheets ---------- */
function confirmSheet(title, body, onYes, danger){
  showSheet('<div class="grab"></div><h3>'+title+'</h3><p class="hint">'+body+'</p>'+
    '<button class="btn '+(danger?'danger':'')+'" id="confirmYes">أيوه</button><div style="height:10px"></div>'+
    '<button class="btn ghost sm" data-act="closeSheet">إلغاء</button>');
  document.getElementById('confirmYes').onclick = ()=>{ closeSheet(); onYes(); };
}

function saveFromSheet(type){
  const valEl = document.getElementById('f_value');
  const note = (document.getElementById('f_note')||{}).value || '';
  let v = valEl ? num(valEl.value) : null;
  const sel = document.getElementById('sheet')._sel || {cat:'other', dir:'out', pending:false};
  const errandEl = document.getElementById('f_errand');
  const errand = errandEl ? errandEl.value.trim() : '';

  if(type === 'overtime'){
    const from = (document.getElementById('f_from')||{}).value;
    const to = (document.getElementById('f_to')||{}).value;
    if(from && to){
      const [fh,fm] = from.split(':').map(Number), [th,tm] = to.split(':').map(Number);
      let mins = (th*60+tm) - (fh*60+fm);
      if(mins < 0) mins += 24*60;
      if(mins > 0 && (v === null || v === 0)) v = Math.round(mins/6)/10;
    }
  }
  if(v === null || v <= 0){ toast('اكتب رقم أكبر من صفر', true); return; }
  if((type === 'lateness' || type === 'permission') && v > 600){ toast('الدقايق كبيرة قوي — راجع الرقم', true); return; }

  let extra = {};
  if(type === 'expense'){
    const cat = errand ? 'errand' : (sel.cat || classify(note));
    extra = { cat, dir: sel.dir || undefined };
  }
  if(type === 'bonus') extra.pending = !!sel.pending;
  if(errand) extra.errand = errand;
  if(addEntry(type, v, note, extra)) closeSheet();
}

/* ---------- data io ---------- */
function exportData(){
  const blob = new Blob([JSON.stringify(S, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'mrtby-' + todayKey() + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  toast('النسخة اتحفظت');
}
function importData(file){
  const r = new FileReader();
  r.onload = ()=>{
    try{
      const s = JSON.parse(r.result);
      if(!s || !s.settings || !s.days) throw new Error('bad');
      s.settings = Object.assign({}, DEFAULT_SETTINGS, s.settings);
      s.demo = false; S = s; save(); render(); toast('البيانات رجعت ✓');
    }catch(e){ toast('الملف مش صالح', true); }
  };
  r.readAsText(file);
}

/* ---------- events ---------- */
document.addEventListener('click', (ev)=>{
  const t = ev.target.closest('[data-act]');
  if(!t) return;
  const act = t.dataset.act;
  const sheetEl = document.getElementById('sheet');

  switch(act){
    case 'go': go(t.dataset.tab); break;
    case 'shiftMonth': shiftMonth(Number(t.dataset.d)); break;
    case 'shiftDay': {
      const d = dateOf(UI.day); d.setDate(d.getDate() + Number(t.dataset.d));
      UI.day = keyOf(d); UI.y = d.getFullYear(); UI.m = d.getMonth()+1; render(); break;
    }
    case 'pickDay': {
      UI.day = t.dataset.k;
      const d = dateOf(UI.day); UI.y = d.getFullYear(); UI.m = d.getMonth()+1;
      go('day'); break;
    }
    case 'nature': {
      const k = UI.day;
      const day = S.days[k] || (S.days[k] = {entries:[]});
      day.nature = t.dataset.n; save(); render(); break;
    }
    case 'add': openSheet(t.dataset.t); break;
    case 'closeSheet': closeSheet(); break;
    case 'quick': { const el = document.getElementById('f_value'); if(el){ el.value = t.dataset.v; } break; }
    case 'cat': {
      sheetEl._sel.cat = t.dataset.c;
      [...document.querySelectorAll('#f_cats button')].forEach(b=>b.classList.toggle('sel', b === t));
      break;
    }
    case 'dir': {
      sheetEl._sel.dir = t.dataset.d;
      [...document.querySelectorAll('#f_dir button')].forEach(b=>b.classList.toggle('sel', b === t));
      break;
    }
    case 'togglePending': {
      sheetEl._sel.pending = !sheetEl._sel.pending;
      t.classList.toggle('on', sheetEl._sel.pending);
      break;
    }
    case 'save': saveFromSheet(t.dataset.t); break;
    case 'del': {
      const id = t.dataset.id;
      const e = dayEntries(UI.day).find(x=>x.id===id);
      confirmSheet('تمسح الحركة؟', e ? (LABELS[e.type] + ' ' + entryValueText(e)) : '', ()=>deleteEntry(id), true);
      break;
    }
    case 'toggle': {
      const key = t.dataset.key;
      S.settings[key] = !S.settings[key];
      save(); render(); break;
    }
    case 'print': window.print(); break;
    case 'export': exportData(); break;
    case 'import': { const f = document.getElementById('importFile'); if(f) f.click(); break; }
    case 'clearDemo': {
      confirmSheet('تمسح بيانات التجربة؟', 'هيفضل إعداداتك (المرتب والمعدلات) وبس.', ()=>{
        const st = S.settings; S = emptyState(); S.demo = false; S.settings = st; save(); render(); toast('اتمسحت');
      }, true);
      break;
    }
    default: break;
  }
});

document.addEventListener('change', (ev)=>{
  const el = ev.target;
  if(el.id === 'importFile' && el.files && el.files[0]){ importData(el.files[0]); return; }
  if(el.dataset && el.dataset.act === 'arrival'){
    const k = UI.day;
    const day = S.days[k] || (S.days[k] = {entries:[]});
    day.arrival = el.value; save(); render(); return;
  }
  if(el.dataset && el.dataset.key){
    const key = el.dataset.key;
    if(el.type === 'number'){ S.settings[key] = el.value === '' ? null : Number(el.value); }
    else { S.settings[key] = el.value; }
    save(); render();
  }
});

document.getElementById('scrim').addEventListener('click', closeSheet);
window.addEventListener('hashchange', ()=>{
  const h = (location.hash||'').replace('#','');
  if(['month','day','days','pay','settings'].includes(h) && h !== UI.tab){ UI.tab = h; render(); window.scrollTo({top:0}); }
});
document.addEventListener('keydown', (ev)=>{ if(ev.key === 'Escape') closeSheet(); });

/* ---------- init ---------- */
(function(){
  const h = (location.hash||'').replace('#','');
  if(['month','day','days','pay','settings'].includes(h)) UI.tab = h;
})();
render();
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{}); });
}
