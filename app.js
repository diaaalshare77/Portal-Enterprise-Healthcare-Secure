'use strict';
// ---------- helpers ----------
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
async function api(path,method='GET',body){
 const r=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 let j={};try{j=await r.json()}catch(e){}
 if(Array.isArray(j))j={items:j};
 return {ok:r.ok,status:r.status,...j};
}
function toast(t,k=''){const d=document.createElement('div');d.className='toast '+k;d.textContent=t;$('#toasts').append(d);setTimeout(()=>d.remove(),3500)}
function err(m){const e=$('#err');if(!e)return;e.textContent=m;e.classList.remove('shake');void e.offsetWidth;e.classList.add('shake')}

// ---------- state ----------
const NAV=[['records','📋','السجلات الطبية',null],['crypto','🔐','التشفير والتوقيع',null],['users','👥','المستخدمون','users'],['audit','🧾','سجل التدقيق','audit']];
const DEMO=[['dr_ahmad','د. أحمد (طبيب)','Dr@Ahmad#2026!'],['nurse_sara','الممرضة سارة (ممرضة)','Nurse#Sara2026!'],['admin_omar','المدير عمر (مدير نظام)','Admin#Omar2026!']];
const S={screen:'welcome',step:1,pendingName:'',me:null,view:'records',data:null,cipher:null,sig:null};
const can=p=>S.me&&S.me.perm.includes(p);

// ---------- screens ----------
const SHIELD='<svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M12 8v6M9 11h6"/></svg>';
function render(){
 clearInterval(render.t);
 const r=$('#root');
 if(S.screen==='welcome')r.innerHTML=`<section class="welcome"><div class="orb o1"></div><div class="orb o2"></div><div class="hero"><div class="shield">${SHIELD}</div><h1>أهلاً بك في منصة الرعاية الصحية الآمنة</h1><p>نحمي سجلات المرضى بالتشفير والمصادقة الثنائية والتحكم بالصلاحيات</p><div class="chips"><span>🔐 تشفير AES-256</span><span>📱 مصادقة ثنائية</span><span>🛡️ صلاحيات حسب الدور</span><span>🧾 سجل تدقيق</span></div><button class="btn big" data-act="start">ابدأ الآن ←</button></div></section>`;
 else if(S.screen==='login')r.innerHTML=loginView();
 else r.innerHTML=appView();
 if(S.screen==='login'&&S.step===2){tick();render.t=setInterval(tick,1000);$('#otp').focus()}
 if(S.screen==='app')bindApp();
}
function loginView(){
 const brand=`<div class="brand"><div><div class="shield" style="margin:auto">${SHIELD}</div><h2>الرعاية الصحية الآمنة</h2><p>سجّل دخولك لتصل إلى السجلات الطبية حسب صلاحياتك</p></div></div>`;
 if(S.step===1)return `<div class="auth">${brand}<div class="formside"><form class="fbox" id="f1" autocomplete="off"><h2>تسجيل الدخول</h2><p class="sub">الخطوة 1 من 2: اسم المستخدم وكلمة المرور</p>
 <label>اسم المستخدم</label><input id="un" placeholder="dr_ahmad" required>
 <label>كلمة المرور</label><div class="pw"><input id="pw" type="password" required><button type="button" data-act="eye">👁</button></div>
 <div class="err" id="err"></div><button class="btn" style="width:100%;margin-top:6px">متابعة</button>
 <div class="demo">حسابات تجريبية (اضغط للتعبئة):<br>${DEMO.map(([id,t])=>`<button type="button" class="btn ghost sm" data-act="fill" data-id="${id}">${t}</button>`).join('')}</div></form></div></div>`;
 return `<div class="auth">${brand}<div class="formside"><form class="fbox" id="f2" autocomplete="off"><h2>التحقق بخطوتين</h2><p class="sub">الخطوة 2 من 2: أهلاً ${esc(S.pendingName)}، أدخل الرمز من تطبيق المصادقة</p>
 <div class="phone"><div class="t">📱 تطبيق المصادقة</div><div class="ring" id="ring"><b id="code">------</b></div><small>يتغير الرمز كل 30 ثانية</small></div>
 <input id="otp" inputmode="numeric" maxlength="6" placeholder="------"><div class="err" id="err"></div>
 <button class="btn" style="width:100%">تحقق ودخول</button><button type="button" class="btn ghost" style="width:100%;margin-top:8px" data-act="back">رجوع</button></form></div></div>`;
}
// the "phone": asks the server for the current code (demo only)
async function tick(){const r=await api('demo/otp');if(!r.ok||!$('#code'))return;$('#code').textContent=r.code;$('#ring').style.setProperty('--p',100-(r.remaining/30)*100)}
function appView(){
 const u=S.me,v=S.view;
 const titles={records:'السجلات الطبية',crypto:'التشفير والتوقيع الرقمي',users:'إدارة المستخدمين',audit:'سجل التدقيق'};
 return `<div class="app"><aside class="side"><h3>🏥 الرعاية الآمنة</h3>${NAV.map(([id,ic,t,p])=>`<button class="nav ${v===id?'on':''}" data-act="nav" data-id="${id}"><span>${ic}</span>${t}${p&&!can(p)?' 🔒':''}</button>`).join('')}<div style="flex:1"></div><button class="nav" data-act="logout">🚪 تسجيل الخروج</button></aside>
 <main class="main"><div class="top"><h2>${titles[v]}</h2><div class="user"><span><b>${esc(u.name)}</b> <span class="badge">${esc(u.label)}</span></span><div class="av">${esc(u.name.replace('د. ','').replace('الممرضة ','').replace('المدير ','')[0])}</div></div></div>${S.data===null?denied():VIEWS[v]()}</main></div>`;
}
const VIEWS={
 records(){return `<div class="card"><h3>قائمة المرضى</h3><p class="sub" style="color:var(--mu);margin:0 0 8px">السجلات مخزنة مشفّرة (AES-256-GCM) على الخادم ولا تُفك إلا لمن يملك صلاحية القراءة.</p><div class="wrap"><table><tr><th>#</th><th>الاسم</th><th>العمر</th><th>الحالة</th><th></th></tr>${S.data.map(p=>`<tr><td>${p.id}</td><td>${p.name?esc(p.name):'●●●● ●●●●'}</td><td>${p.age}</td><td><span class="badge">🔒 مشفّر</span></td><td><button class="btn sm" data-act="open" data-id="${p.id}">فتح السجل</button></td></tr>`).join('')}</table></div></div>
  <div class="card"><h3>صلاحياتك الحالية</h3><p>${can('read')?'<span class="badge ok">قراءة</span> ':'<span class="badge no">قراءة ✘</span> '}${can('write')?'<span class="badge ok">تعديل</span> ':'<span class="badge no">تعديل ✘</span> '}${can('users')?'<span class="badge ok">إدارة المستخدمين</span>':'<span class="badge no">إدارة المستخدمين ✘</span>'}</p></div>`},
 crypto(){return `<div class="card"><h3>🔒 تشفير وفك تشفير نص (على الخادم)</h3><label>النص (بيانات وهمية)</label><textarea id="pt" rows="2">Patient: Ahmad Ali | Diagnosis: Hypertension</textarea><label>كلمة مرور التشفير</label><input id="k1" value="Str0ng#Key2026"><button class="btn" style="margin-top:10px" data-act="enc">شفّر</button>
  <div class="out" id="ct">${S.cipher?'Salt: '+S.cipher.salt+'\nIV: '+S.cipher.iv+'\nCipher: '+S.cipher.cipher:'—'}</div>
  <label>كلمة مرور فك التشفير</label><input id="k2" value="Str0ng#Key2026"><button class="btn ghost" style="margin-top:10px" data-act="dec">فك التشفير</button><div class="msg" id="dm"></div></div>
  <div class="card"><h3>✍️ التوقيع الرقمي (RSA-2048 + SHA-256)</h3><label>النص المراد توقيعه</label><textarea id="sg" rows="2">Lab report #1042: Normal</textarea><div class="out" id="hs">SHA-256: …</div><button class="btn" style="margin-top:10px" data-act="sign">وقّع</button> <button class="btn ghost" style="margin-top:10px" data-act="verify">تحقق</button><div class="msg" id="sm"></div></div>`},
 users(){return `<div class="card"><h3>المستخدمون</h3><div class="wrap"><table><tr><th>المستخدم</th><th>الاسم</th><th>الدور</th><th>الحالة</th><th></th></tr>${S.data.map(u=>`<tr><td dir="ltr">${esc(u.id)}</td><td>${esc(u.name)}</td><td>${esc(u.label)}</td><td>${u.locked?`<span class="badge no">مقفل ${fmt(u.locked)}</span>`:`<span class="badge ok">نشط</span>`} <small>فشل: ${u.fails}/5</small></td><td>${u.locked?`<button class="btn sm" data-act="unlock" data-id="${esc(u.id)}">فك القفل</button>`:''}</td></tr>`).join('')}</table></div></div>`},
 audit(){const L=S.data;return `<div class="stats"><div class="stat"><b>${L.length}</b>أحداث</div><div class="stat"><b>${L.filter(x=>!x.ok).length}</b>مرفوضة</div><div class="stat"><b>${L.filter(x=>x.a==='login'&&!x.ok).length}</b>دخول فاشل</div></div><div class="card"><h3>السجل</h3><div class="wrap"><table><tr><th>الوقت</th><th>المستخدم</th><th>العملية</th><th>التفاصيل</th><th>النتيجة</th></tr>${L.map(x=>`<tr><td dir="ltr">${esc(x.t)}</td><td dir="ltr">${esc(x.u)}</td><td>${esc(x.a)}</td><td>${esc(x.r)}</td><td><span class="badge ${x.ok?'ok':'no'}">${x.ok?'نجح':'مرفوض'}</span></td></tr>`).join('')||'<tr><td colspan="5">لا توجد أحداث</td></tr>'}</table></div></div>`}
};
const denied=()=>`<div class="card"><h3 class="no">⛔ Permission denied</h3><p>دورك لا يملك صلاحية الوصول لهذه الصفحة.</p></div>`;

// ---------- navigation: each page loads its data from the API ----------
const ENDPOINT={records:'patients',users:'users',audit:'audit',crypto:null};
async function go(view){
 S.view=view;S.data=[];
 if(ENDPOINT[view]){const r=await api(ENDPOINT[view]);if(r.status===401){return toLogin()}
  if(r.status===403){S.data=null;toast('Permission denied: صلاحياتك لا تسمح','no')}else S.data=r.items}
 render();
}
function toLogin(){S.me=null;S.screen='login';S.step=1;render()}

// ---------- actions ----------
async function doLogin(username,password){
 const r=await api('login','POST',{username,password});
 if(r.ok){S.pendingName=r.name;S.step=2;render()}
 else if(r.status===423)err('الحساب مقفل. حاول بعد '+fmt(r.retry));
 else err('بيانات الدخول غير صحيحة');
}
async function doOtp(code){
 const r=await api('otp','POST',{code});
 if(r.ok){S.me=r.user;S.screen='app';S.step=1;toast('مرحباً '+r.user.name,'ok');go('records')}
 else if(r.status===423){S.step=1;render();err('تم قفل الحساب 15 دقيقة بعد 5 محاولات فاشلة');toast('تم قفل الحساب','no')}
 else if(r.status===401&&r.left===undefined){S.step=1;render();err('انتهت الجلسة، أعد المحاولة')}
 else err('رمز غير صحيح. المحاولات المتبقية: '+r.left);
}
async function openRecord(id){
 const r=await api('patients/'+id);
 if(r.status===403)return toast('Permission denied: لا تملك صلاحية قراءة السجلات','no');
 const w=can('write'),d=r.data;
 $('#modal').innerHTML=`<div class="mback" data-act="closeback"><div class="mbox"><h3>${esc(r.name)} <span class="badge ok">تم فك التشفير</span></h3>
 <label>التشخيص</label><input id="m-dx" value="${esc(d.dx)}" ${w?'':'disabled'}><label>الأدوية</label><input id="m-md" value="${esc(d.meds)}" ${w?'':'disabled'}><label>ملاحظات</label><textarea id="m-nt" rows="2" ${w?'':'disabled'}>${esc(d.notes)}</textarea>
 <div class="out" id="m-c" style="display:none">${esc(r.cipher)}…</div>
 <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">${w?`<button class="btn" data-act="save" data-id="${id}">حفظ التعديل</button>`:''}<button class="btn ghost" data-act="cipher">عرض النص المشفّر</button><button class="btn ghost" data-act="close">إغلاق</button></div></div></div>`;
}
async function saveRecord(id){
 const r=await api('patients/'+id,'PUT',{dx:$('#m-dx').value,meds:$('#m-md').value,notes:$('#m-nt').value});
 if(r.status===403)return toast('Permission denied','no');
 $('#modal').innerHTML='';toast('تم حفظ السجل مشفّراً','ok');
}
function bindApp(){const s=$('#sg');if(s){const h=async()=>{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s.value));$('#hs').textContent='SHA-256: '+[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')};s.oninput=h;h()}}
async function cryptoAct(a){
 if(a==='enc'){const r=await api('crypto/encrypt','POST',{text:$('#pt').value,password:$('#k1').value});if(!r.ok)return toast('خطأ في التشفير','no');S.cipher=r;$('#ct').textContent='Salt: '+r.salt+'\nIV: '+r.iv+'\nCipher: '+r.cipher;$('#dm').textContent=''}
 if(a==='dec'){if(!S.cipher){$('#dm').innerHTML='<span class="no">شفّر أولاً</span>';return}const r=await api('crypto/decrypt','POST',{salt:S.cipher.salt,iv:S.cipher.iv,cipher:S.cipher.cipher,password:$('#k2').value});$('#dm').innerHTML=r.ok?'<span class="ok">نجح فك التشفير:</span> <span dir="ltr">'+esc(r.text)+'</span>':'<span class="no">فشل: مفتاح خاطئ أو بيانات معدّلة (bad decrypt)</span>'}
 if(a==='sign'){const r=await api('sign','POST',{text:$('#sg').value});S.sig=r.signature;$('#sm').innerHTML='<span class="ok">تم التوقيع.</span> عدّل النص ثم اضغط تحقق.'}
 if(a==='verify'){if(!S.sig){$('#sm').innerHTML='<span class="no">وقّع أولاً</span>';return}const r=await api('verify','POST',{text:$('#sg').value,signature:S.sig});$('#sm').innerHTML=r.valid?'<span class="ok">Verified OK: النص لم يتغير</span>':'<span class="no">Verification failure: النص تغيّر بعد التوقيع</span>'}
}

// ---------- events ----------
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act,id=el.dataset.id;
 if(a==='closeback'&&e.target!==el)return;
 if(a==='start'){S.screen='login';render()}
 else if(a==='eye'){const i=$('#pw');i.type=i.type==='password'?'text':'password'}
 else if(a==='fill'){$('#un').value=id;$('#pw').value=DEMO.find(d=>d[0]===id)[2]}
 else if(a==='back'){S.step=1;render()}
 else if(a==='logout'){await api('logout','POST');toLogin()}
 else if(a==='nav')go(id);
 else if(a==='open')openRecord(id);
 else if(a==='save')saveRecord(id);
 else if(a==='cipher'){const c=$('#m-c');c.style.display=c.style.display==='none'?'block':'none'}
 else if(a==='close'||a==='closeback')$('#modal').innerHTML='';
 else if(a==='unlock'){const r=await api('users/'+id+'/unlock','POST');if(r.ok){toast('تم فك قفل '+id,'ok');go('users')}}
 else if(['enc','dec','sign','verify'].includes(a))cryptoAct(a);
});
document.addEventListener('submit',e=>{e.preventDefault();
 if(e.target.id==='f1')doLogin($('#un').value.trim(),$('#pw').value);
 if(e.target.id==='f2')doOtp($('#otp').value.trim());
});
document.addEventListener('input',e=>{if(e.target.id==='otp'&&e.target.value.length===6)doOtp(e.target.value)});

// restore the session after a page refresh
(async()=>{const r=await api('me');if(r.user){S.me=r.user;S.screen='app';go('records')}else render()})();
