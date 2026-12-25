/* 貝多媽媽 線上訂購平台 — 原型前端
 * 路由：/ 首頁、/shop/[分類]/、/products/商品id/、/checkout/、/member/、/store/（建置時每頁預先產生 HTML）
 * 正式版會改成 Next.js 每頁獨立網址（SEO 需要），互動邏輯可沿用
 */
(function(){
  const D = window.BDM, $ = (s,el=document)=>el.querySelector(s), $$=(s,el=document)=>[...el.querySelectorAll(s)];
  const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => n.toLocaleString('zh-TW');
  const byId = id => D.products.find(p=>p.id===id);
  const catOf = id => D.categories.find(c=>c.id===id);
  // 口味：[代碼, 名稱, 標記, 價格]
  const flavorsOf = p => (p.flavors||[]).map(([code,name,mark,price])=>({code,name,mark,price}));
  const flavorOf = (p,code) => flavorsOf(p).find(f=>f.code===code);
  const priceOf = (p,code) => { const f=code&&flavorOf(p,code); return (f&&f.price)||p.price; };
  const minMax = p => { const ps=[p.price,...flavorsOf(p).map(f=>f.price||p.price)]; return [Math.min(...ps),Math.max(...ps)]; };
  const markHTML = m => m==='季'?'<span class="fm season">季節限定</span>':m==='冬'?'<span class="fm winter">冬季限定</span>':m==='new'?'<span class="fm new">NEW</span>':'';
  const store = { get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}}, set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}} };
  const ss = { get(k,d){try{return JSON.parse(sessionStorage.getItem(k))??d}catch(e){return d}}, set(k,v){try{sessionStorage.setItem(k,JSON.stringify(v))}catch(e){}} };
  const LOGO_MARK = $('#tpl-mark').innerHTML;

  /* ───────── 購物車 ───────── */
  let cart = store.get('bdm-cart', {});
  const cartItems = () => Object.entries(cart).map(([key,q])=>{ const [id,code]=key.split('|'); const p=byId(id); return p&&{key,p,q,f:code?flavorOf(p,code):null,price:priceOf(p,code)}; }).filter(Boolean);
  const subtotal = () => cartItems().reduce((s,x)=>s+x.price*x.q,0);
  const hasFrozen = () => cartItems().some(x=>x.p.temp==='frozen');
  function saveCart(bump){
    store.set('bdm-cart',cart);
    const n = cartItems().reduce((s,x)=>s+x.q,0), b=$('#cartBadge');
    b.textContent=n; b.classList.toggle('show',n>0);
    if(bump){b.classList.remove('bump');void b.offsetWidth;b.classList.add('bump')}
    renderDrawer();
  }
  function add(id,q=1,code){ const p=byId(id); const fs=flavorsOf(p); if(!code&&fs.length===1) code=fs[0].code; const key=code?`${id}|${code}`:id; cart[key]=(cart[key]||0)+q; saveCart(true); toast(`已加入購物車：${p.name}${code&&fs.length>1?'・'+flavorOf(p,code).name:''}`); }
  function setQty(id,q){ if(q<=0) delete cart[id]; else cart[id]=q; saveCart(); }

  function renderDrawer(){
    const items=cartItems(), sub=subtotal(), el=$('#drawerBody'), ft=$('#drawerFoot');
    if(!items.length){
      el.innerHTML=`<div class="empty"><div style="width:110px;margin:0 auto 12px">${LOGO_MARK}</div><p>購物車還是空的<br>先去逛逛新春年貨吧</p><a class="btn btn-rose btn-sm" href="shop/cny/" data-close>逛年貨</a></div>`;
      ft.hidden=true; return;
    }
    ft.hidden=false;
    el.innerHTML=items.map(({key,p,q,f,price})=>`
      <div class="ci">
        <div class="thumb" style="background:${ARTBG(p.cat)}">${ART(p.art)}</div>
        <div><h4>${esc(p.name)}${f&&flavorsOf(p).length>1?`<br><span style="font-weight:500;color:var(--ink-2)">${esc(f.code)} ${esc(f.name)}</span>`:''}</h4><small>${esc(p.spec)}・${p.temp==='frozen'?'冷凍':'常溫'}</small>
          <div class="mini"><button data-q="${key}" data-d="-1" aria-label="減少">−</button><span class="num">${q}</span><button data-q="${key}" data-d="1" aria-label="增加">+</button><small>${esc(p.unit||'')}</small></div></div>
        <div><div class="p">$${money(price*q)}</div><button class="rm" data-rm="${key}">移除</button></div>
      </div>`).join('');
    // 免運進度：冷凍以冷凍門檻、否則以常溫門檻
    const rule = hasFrozen()? D.shipping.frozen : D.shipping.ambient;
    const left = Math.max(0, rule.freeOver - sub), pct=Math.min(100, sub/rule.freeOver*100);
    ft.innerHTML=`
      <div class="progress">${left>0?`${esc(rule.name)}再買 <b class="num">$${money(left)}</b> 就免運（週四外送滿 699 免運）`:`已達 ${esc(rule.name)} 免運門檻`}
        <div class="bar"><i style="width:${pct}%"></i></div></div>
      <div class="sum-row"><span>小計</span><span class="num">$${money(sub)}</span></div>
      <div class="sum-row"><span>運費</span><span>結帳時依取貨方式計算</span></div>
      <a class="btn btn-rose btn-block" href="checkout/" data-close>前往結帳</a>`;
  }
  document.addEventListener('click',e=>{
    const t=e.target.closest('[data-add],[data-q],[data-rm],[data-close],[data-open-cart],[data-menu]');
    if(!t) return;
    if(t.dataset.add){ e.preventDefault(); add(t.dataset.add); }
    if(t.dataset.q){ const id=t.dataset.q; setQty(id,(cart[id]||0)+(+t.dataset.d)); }
    if(t.dataset.rm){ setQty(t.dataset.rm,0); }
    if(t.hasAttribute('data-open-cart')){ openDrawer(true); }
    if(t.hasAttribute('data-close')){ openDrawer(false); $('#mnav').classList.remove('on'); }
    if(t.hasAttribute('data-menu')){ $('#mnav').classList.toggle('on'); }
  });
  function openDrawer(on){ $('#drawer').classList.toggle('on',on); $('#scrim').classList.toggle('on',on); $('#drawer').setAttribute('aria-hidden',!on); if(on) $('#drawer button').focus(); }
  $('#scrim').addEventListener('click',()=>openDrawer(false));
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'){openDrawer(false);$('#mnav').classList.remove('on')} });

  let tt; function toast(msg){ const t=$('#toast'); t.innerHTML=`<i>✓</i>${esc(msg)}`; t.classList.add('on'); clearTimeout(tt); tt=setTimeout(()=>t.classList.remove('on'),2200); }

  /* ───────── 倒數 ───────── */
  function cdHTML(id){ return `<div class="cd" id="${id}" aria-live="off">${['天','時','分','秒'].map(u=>`<div><span class="num">--</span><small>${u}</small></div>`).join('')}</div>`; }
  function tick(){
    $$('[data-cd]').forEach(el=>{
      const target = new Date(D.cnyCutoff);
      let s=Math.max(0,(target-new Date())/1000|0);
      const v=[s/86400|0,(s%86400)/3600|0,(s%3600)/60|0,s%60];
      $$('.num',el).forEach((n,i)=>n.textContent=String(v[i]).padStart(2,'0'));
    });
  }
  setInterval(tick,1000);

  /* ───────── 元件 ───────── */
  const cardHTML = p => { const fs=flavorsOf(p), [lo,hi]=minMax(p); return `
    <article class="card rv">
      <a class="pic" href="products/${p.id}/" style="background:${ARTBG(p.cat)}" aria-label="${esc(p.name)}">
        ${ART(p.art)}
        <div class="tags">${p.tag?`<span class="tag">${esc(p.tag)}</span>`:''}${p.temp==='frozen'?'<span class="tag cold">冷凍</span>':''}${p.own?'<span class="tag own">自家</span>':''}</div>
        ${fs.length>1?`<span class="flv-count">${fs.length} 種口味</span>`:''}
      </a>
      <div class="body">
        <div class="meta">${esc(p.brand||'貝多媽媽')}${p.age?'・'+esc(p.age):''}${p.season?'・'+esc(p.season):''}</div>
        <h3><a href="products/${p.id}/">${esc(p.name)}</a>${p.todo?'<span class="todo-dot" title="價格或內容待店內核對"></span>':''}</h3>
        <div class="spec">${esc(p.spec)}</div>
        <div class="price-row"><div class="price"><small>$</small>${money(lo)}${hi>lo?'<small> 起</small>':''}<small class="unit">／${esc(p.unit||'件')}</small>${p.list?`<del>$${money(p.list)}</del>`:''}</div>
          ${fs.length>1?`<a class="add" href="products/${p.id}/" aria-label="選擇口味：${esc(p.name)}"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></a>`:`<button class="add" data-add="${p.id}" aria-label="加入購物車：${esc(p.name)}"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>`}</div>
      </div>
    </article>`; };
  const wave = (color,flip) => `<svg class="wave" viewBox="0 0 1440 48" preserveAspectRatio="none" style="color:${color};${flip?'transform:scaleY(-1)':''}" aria-hidden="true"><path fill="currentColor" d="M0 24c120-24 240-24 360 0s240 24 360 0 240-24 360 0 240 24 360 0v24H0z"/></svg>`;

  /* ───────── 頁面 ───────── */
  const V = {};
  V.home = () => `
    <section class="hero">
      <div class="wrap">
        <div>
          <span class="eyebrow rv"><i>芽米寶貝</i>林口門市・寄餐 40 贈 8 活動中</span>
          <h1 class="rv">過年回家<br><em>寶寶的飯<svg viewBox="0 0 200 20" preserveAspectRatio="none"><path d="M4 14C50 4 150 4 196 12"/></svg></em><br>也幫你備好了</h1>
          <p class="lead rv">芽米寶貝林口門市。寶寶泥、高湯粥、炊飯到米餅，門市菜單線上都買得到；再加上自家滴雞精與木耳飲，年貨一次買齊。</p>
          <div class="hero-cta rv"><a class="btn btn-rose" href="shop/cny/">逛新春年貨</a><a class="btn btn-ghost" href="#age">照月齡挑</a></div>
          <div class="countdown rv"><div class="lbl"><b>年前冷凍宅配</b>收單倒數</div><div data-cd="cny">${cdHTML('cd1')}</div></div>
        </div>
        <div class="hero-art">
          <div class="hero-blob"></div>
          <div class="float f1" style="background:${ARTBG('baby')};border-radius:50%;padding:8%">${ART('bowl')}</div>
          <div class="float f2" style="background:${ARTBG('snack')};border-radius:30%;padding:8%">${ART('cracker')}</div>
          <div class="float f3" style="background:${ARTBG('mama')};border-radius:30%;padding:8%">${ART('bottle')}</div>
          <div class="float f4" style="background:#fff;border-radius:50%;padding:8%">${ART('box')}</div>
          <div class="hero-mark">${LOGO_MARK}</div>
          <div class="sticker"><span>寄餐<br><b style="font-size:1.45em">40贈8</b><br>送3次外送</span></div>
        </div>
      </div>
    </section>
    ${wave('var(--paper)')}
    <section class="sec paper" style="padding-top:40px">
      <div class="wrap">
        <div class="sec-head rv"><div><div class="en">Shop by category</div><h2>今天想幫誰買？</h2></div></div>
        <div class="cats">${D.categories.map(c=>{const p=D.products.find(x=>x.cat===c.id);return `
          <a class="cat bg-${c.color} rv" href="shop/${c.id}/"><div><small>${esc(c.en)}</small><h3>${esc(c.name)}</h3><p>${esc(c.desc)}</p></div><div class="art">${ART(p?p.art:'box')}</div></a>`}).join('')}</div>
      </div>
    </section>
    <section class="sec paper" style="padding-top:20px">
      <div class="wrap">
        <div class="sec-head rv"><div><div class="en">Lunar New Year</div><h2>新春年貨</h2><p>送長輩、送新手爸媽，也給自己家的寶寶備一份</p></div><a class="link-more" href="shop/cny/">看全部年貨</a></div>
        <div class="grid">${D.products.filter(p=>p.cat==='cny').slice(0,4).map(cardHTML).join('')}</div>
      </div>
    </section>
    ${wave('var(--paper)',true)}
    <section class="sec" id="age">
      <div class="wrap group">
        <div class="group-card rv">
          <div class="en" style="font-family:var(--round);letter-spacing:.14em;font-size:14px;opacity:.85">BY AGE</div>
          <h2>寶寶幾個月？<br>照月齡挑</h2>
          <p>第一次買副食品不知道從哪開始？照寶寶月齡往下找，每一階段適合的系列都整理好了。不確定的話，也可以打電話或 LINE 問門市。</p>
          <a class="btn btn-ghost" style="background:#fff;border-color:#fff;box-shadow:0 4px 0 var(--rose-d)" href="tel:${D.store.phone.replace(/-/g,'')}">打給門市 ${esc(D.store.phone)}</a>
          <div class="cloud">${CLOUD}</div>
        </div>
        <ol class="ages">
          ${[['4','寶寶泥','A','第一口，單一食材好觀察過敏'],['6','蔬果高湯粥','B','開始吃粥，蔬果熬高湯'],['7','雞骨・魚骨高湯粥','C','加入肉類與魚，口味最多'],['13','炊飯・燴料','D','從粥進階到飯，練習咀嚼'],['15','芽米八寶粥','G','甜粥，早餐點心都適合'],['18','烏龍麵・水餃・貝果','F','跟大人吃得差不多了']].map(([m,n,id,d])=>`
          <li class="rv"><a href="products/${id}/"><span class="m num">${m}<small>M+</small></span><span><b>${esc(n)}</b><small>${esc(d)}</small></span><i aria-hidden="true">→</i></a></li>`).join('')}
        </ol>
      </div>
    </section>
    <section class="sec paper">
      <div class="wrap">
        <div class="sec-head rv"><div><div class="en">Best sellers</div><h2>媽媽們的回購清單</h2></div><a class="link-more" href="shop/meal/">寶寶粥・泥</a></div>
        <div class="grid">${D.bestSellers.map(id=>cardHTML(byId(id))).join('')}</div>
      </div>
    </section>
    <section class="sec" style="padding-top:0">
      <div class="wrap"><div class="promo rv">
        <div><div class="en" style="font-family:var(--round);letter-spacing:.14em;font-size:14px;color:var(--rose-d)">KEEP ＆ DELIVERY</div>
          <h2>你寄餐，我外送</h2>
          <p>寄餐買 40 組送 8 組，再送 3 次免費週四外送。買起來放在門市冷凍庫，想吃再拿，不佔家裡冰箱。</p>
          <p class="hint" style="color:var(--ink-2)">週四預約外送：${esc(D.deliveryAreas)}<br>寄餐購買限林口門市</p></div>
        <div class="promo-num"><span class="num">40</span><i>贈</i><span class="num">8</span></div>
      </div></div>
    </section>
    <section class="sec rose">
      <div class="wrap keep">
        <div>
          <div class="en rv" style="font-family:var(--round);color:var(--rose);letter-spacing:.14em;font-size:14px">MEMBER ＆ KEEP</div>
          <h2 class="rv">店裡的會員<br>線上直接接得上</h2>
          <p class="rv" style="color:var(--ink-2)">已經是門市會員？用 LINE 登入、驗證手機號碼，就會自動帶入你在店裡的會員資料。</p>
          <ul class="rv"><li>寄餐還剩幾包、什麼時候到期，手機就查得到</li><li>門市與官網點數合併，消費都算數</li><li>手機簡訊驗證才看得到，別人拿你電話也查不到</li></ul>
          <a class="btn btn-line rv" href="member/">用 LINE 登入查詢</a>
        </div>
        <div class="phone rv">
          <div class="hello">早安，芽芽會員</div><div class="who">王○○ 的寄餐</div>
          ${D.demoMember.keep.map(k=>`<div class="balance"><div class="row"><b>${esc(k.item)}</b><span class="left">${k.left}<small style="font-size:13px"> 包</small></span></div><div class="bar"><i style="width:${k.left/k.total*100}%"></i></div><div class="hint" style="margin-top:6px">到期 ${esc(k.exp)}</div></div>`).join('')}
          <div class="pts"><span>會員點數</span><b class="num">${D.demoMember.points} 點</b></div>
        </div>
      </div>
    </section>
    ${V.storeSec()}
    <section class="sec paper"><div class="wrap">
      <div class="sec-head rv" style="justify-content:center;text-align:center"><div><div class="en">FAQ</div><h2>常見問題</h2></div></div>
      ${V.faq()}
    </div></section>`;

  V.storeSec = () => `
    <section class="sec" id="store">
      <div class="wrap store">
        <div class="store-info rv">
          <div class="en" style="font-family:var(--round);color:var(--rose);letter-spacing:.14em;font-size:14px">VISIT US</div>
          <h3>芽米寶貝 林口門市</h3>
          <div class="svc"><span>哺乳室</span><span>寄餐服務</span><span>週四外送</span><span>芽米寶貝林口門市</span></div>
          <dl>
            <dt>地址</dt><dd>${esc(D.store.address)}</dd>
            <dt>電話</dt><dd><a href="tel:${D.store.phone.replace(/-/g,'')}">${esc(D.store.phone)}</a></dd>
            <dt>時間</dt><dd>${esc(D.store.hours)}<span class="todo-dot" title="待確認"></span></dd>
            <dt>LINE</dt><dd>${esc(D.store.line)}<span class="todo-dot" title="待確認"></span></dd>
          </dl>
          <a class="btn btn-rose btn-sm" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(D.store.mapQuery)}">Google 地圖導航</a>
        </div>
        <div class="map rv"><iframe title="貝多媽媽林口門市地圖" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(D.store.address)}&z=16&output=embed"></iframe></div>
      </div>
    </section>`;

  V.faq = () => `<div class="faq">${[
    ['冷凍商品怎麼寄？','冷凍商品走低溫宅配。林口、龜山、新莊、泰山、五股、八里、南崁可以預約週四外送。'],
    ['寄餐 40 贈 8 怎麼算？','寄餐買 40 組送 8 組，再送 3 次免費週四外送。寄餐購買限林口門市，線上下單時選「寄餐」即可。'],
    ['什麼是寄餐？','一次買多比較划算，但家裡冰箱放不下？可以先寄放在門市冷凍庫，之後分次來拿。登入會員就能看到剩幾包、什麼時候到期。'],
    ['我是門市會員，線上要重新註冊嗎？','不用。用 LINE 登入後輸入手機號碼，收到簡訊驗證碼確認是本人，就會自動帶入店裡的會員資料與點數。'],
    ['年前最晚什麼時候下單？','冷凍宅配 1/28 收單（以物流公告為準），門市自取與林口外送可以再晚一點，請留意 LINE 公告。'],
    ['食品可以退換貨嗎？','食品依法不適用七天鑑賞期。如果收到時有瑕疵或退冰，請拍照並在 24 小時內透過 LINE 聯絡我們。']
  ].map(([q,a])=>`<details class="rv"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>`;

  V.shop = (catId) => {
    const c = catOf(catId), age = ss.get('bdm-age','all');
    const ageOk = p => age==='all' || (age==='a'&&/^[4-6] 個月/.test(p.age)) || (age==='b'&&/^([7-9]|1[0-2]) 個月/.test(p.age)) || (age==='c'&&/^1[3-9] 個月/.test(p.age));
    const list = D.products.filter(p=>(!c||p.cat===c.id) && ageOk(p));
    setMeta(c?`${c.name}｜芽米寶貝林口門市・貝多媽媽`:'全部商品｜芽米寶貝林口門市・貝多媽媽', c?`${c.name}：${c.desc}。林口門市自取、外送、冷凍宅配。`:null);
    return `<div class="page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / ${c?esc(c.name):'全部商品'}</div>
      <h1>${c?esc(c.name):'全部商品'}</h1><p style="color:var(--ink-2);margin:0 0 26px">${c?esc(c.desc):'芽米寶貝林口門市全品項，加上自家媽媽養生商品'}</p>
      <div class="filters">
        <a class="chip ${!c?'on':''}" href="shop/">全部</a>
        ${D.categories.map(x=>`<a class="chip ${c&&c.id===x.id?'on':''}" href="shop/${x.id}/">${esc(x.name)}</a>`).join('')}
      </div>
      <div class="filters" role="group" aria-label="依月齡">
        ${[['all','全部月齡'],['a','4–6 個月'],['b','7–12 個月'],['c','13 個月以上']].map(([k,l])=>`<button class="chip ${age===k?'on':''}" data-age="${k}">${l}</button>`).join('')}
      </div>
      <div class="grid">${list.map(cardHTML).join('')||'<p class="empty">這個月齡目前沒有商品</p>'}</div>
    </div></div>`;
  };
  document.addEventListener('click',e=>{const b=e.target.closest('[data-age]'); if(b){ss.set('bdm-age',b.dataset.age); route();}});

  V.product = (id) => {
    const p=byId(id); if(!p) return V.notfound();
    const c=catOf(p.cat);
    const fs0=flavorsOf(p);
    setMeta(`${p.brand==='芽米寶貝'?'芽米寶貝 ':''}${p.name}｜芽米寶貝林口門市・貝多媽媽`, `${p.brand==='芽米寶貝'?'芽米寶貝':''}${p.name}（${p.spec}）${fs0.length>1?'，共 '+fs0.length+' 種口味：'+fs0.slice(0,4).map(f=>f.name).join('、')+'等':''}。${p.desc||c.desc} 林口門市自取、週四外送、冷凍宅配。`);
    setProductLD(p);
    const rel=D.products.filter(x=>x.cat===p.cat&&x.id!==p.id).slice(0,4);
    const fs=flavorsOf(p), sel=fs[0];
    return `<div class="page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / <a href="shop/${c.id}/">${esc(c.name)}</a> / ${esc(p.name)}</div>
      <div class="pd">
        <div class="pd-pic" style="background:${ARTBG(p.cat)}">${ART(p.art)}</div>
        <div>
          <div class="meta" style="color:var(--ink-3)">${esc(p.brand||'貝多媽媽')}</div>
          <h1>${esc(p.name)}</h1>
          <div class="spec">${esc(p.spec)}</div>
          <div class="price"><small>$</small><span id="pdPrice">${money(priceOf(p,sel&&sel.code))}</span><small class="unit">／${esc(p.unit||'件')}</small>${p.list?`<del>$${money(p.list)}</del>`:''}</div>
          <p style="color:var(--ink-2);margin:18px 0 0">${esc(p.desc||c.desc)}</p>
          ${fs.length>1?`<div class="flv" role="radiogroup" aria-label="選擇口味"><div class="flv-h">選擇口味 <small>${fs.length} 種</small></div>${fs.map((f,i)=>`<label class="flv-o"><input type="radio" name="flv" value="${esc(f.code)}" ${i===0?'checked':''}><span><em>${esc(f.code)}</em>${esc(f.name)}${markHTML(f.mark)}${f.price&&f.price!==p.price?`<b class="num">$${f.price}</b>`:''}</span></label>`).join('')}</div>`:''}
          <div class="facts">
            <div><small>適合</small><b>${esc(p.age||'全家')}</b></div>
            ${p.season?`<div><small>調味</small><b>${esc(p.season)}</b></div>`:''}
            <div><small>保存</small><b>${p.temp==='frozen'?'冷凍 −18°C':'常溫'}</b></div>
            <div><small>配送</small><b>${p.temp==='frozen'?'冷凍宅配／寄餐':'常溫宅配'}</b></div>
          </div>
          <div class="buy-row">
            <div class="qty"><button data-qd="-1" aria-label="減少">−</button><input id="qty" value="1" inputmode="numeric" aria-label="數量"><button data-qd="1" aria-label="增加">+</button></div>
            <button class="btn btn-rose" id="addBtn" style="flex:1">加入購物車</button>
          </div>
          ${p.temp==='frozen'?`<div class="note">冷凍商品可以選「寄餐」：40 組贈 8 組，放門市冷凍庫分次拿，再送 3 次週四外送。</div>`:''}
          ${(p.cat==='meal'||p.cat==='adv')?`<div class="note" style="background:#fff;border:1.5px solid var(--line)"><b>小提醒</b><br>${esc(D.tips)}</div>`:''}
          ${p.todo?`<div class="note" style="background:#F6EDE3">原型提示：這項商品的價格或內容為示意，上線前用店內菜單核對。</div>`:''}
        </div>
      </div>
      ${rel.length?`<div class="sec-head" style="margin-top:72px"><div><div class="en">You may also like</div><h2>同類推薦</h2></div></div><div class="grid">${rel.map(cardHTML).join('')}</div>`:''}
    </div></div>`;
  };
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-qd]'); if(b){const i=$('#qty'); i.value=Math.max(1,(parseInt(i.value)||1)+(+b.dataset.qd));}
    if(e.target.id==='addBtn'){ const id=CUR.arg; const r=$('[name=flv]:checked'); add(id,Math.max(1,parseInt($('#qty').value)||1),r&&r.value); }
  });

  V.checkout = () => {
    setMeta('結帳｜貝多媽媽');
    const items=cartItems(); if(!items.length) return `<div class="page"><div class="wrap"><h1>結帳</h1><div class="empty"><p>購物車是空的</p><a class="btn btn-rose" href="shop/">去逛逛</a></div></div></div>`;
    const frozen=hasFrozen(), sel=ss.get('bdm-ship', frozen?'frozen':'ambient');
    const opts=Object.entries(D.shipping).map(([k,s])=>{
      const dis = (k==='ambient'&&frozen) || (k==='keep'&&!frozen);
      return `<label class="opt ${dis?'disabled':''}"><input type="radio" name="ship" value="${k}" ${sel===k&&!dis?'checked':''} ${dis?'disabled':''}><span><b>${esc(s.name)}</b><small>${esc(s.note)}${dis&&k==='ambient'?'（購物車有冷凍商品）':''}${dis&&k==='keep'?'（只限冷凍商品）':''}</small></span><span class="fee" data-fee="${k}"></span></label>`;
    }).join('');
    return `<div class="page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / 結帳</div><h1>結帳</h1>
      <form class="two" id="coForm" novalidate>
        <div>
          <div class="panel"><h2><span class="n">1</span>取貨方式</h2><div class="opts">${opts}</div></div>
          <div class="panel"><h2><span class="n">2</span>收件資料</h2>
            <div class="row2"><div class="field"><label for="f-name">姓名</label><input id="f-name" autocomplete="name" required maxlength="20"></div>
            <div class="field"><label for="f-tel">手機</label><input id="f-tel" type="tel" autocomplete="tel" inputmode="numeric" pattern="09[0-9]{8}" placeholder="09xxxxxxxx" required></div></div>
            <div class="field" id="addrField"><label for="f-addr">地址</label><input id="f-addr" autocomplete="street-address" maxlength="80"></div>
            <div class="field"><label for="f-date">希望到貨日</label><input id="f-date" type="date"></div>
            <div class="field"><label for="f-note">備註</label><textarea id="f-note" maxlength="200" placeholder="例如：送禮請不要放價格單"></textarea></div>
          </div>
          <div class="panel"><h2><span class="n">3</span>付款方式</h2><div class="opts">
            ${[['card','信用卡一次付清','Visa／Master／JCB，於綠界付款頁輸入，本站不經手卡號'],['atm','ATM 虛擬帳號','48 小時內轉帳，入帳後自動確認'],['linepay','LINE Pay','跳轉 LINE Pay 付款']].map(([k,t,n],i)=>`<label class="opt"><input type="radio" name="pay" value="${k}" ${i===0?'checked':''}><span><b>${t}</b><small>${n}</small></span></label>`).join('')}
          </div></div>
          <div class="panel"><h2><span class="n">4</span>電子發票</h2>
            <div class="field"><select id="f-inv" aria-label="發票類型"><option>會員載具（寄到 Email）</option><option>手機條碼載具</option><option>公司統編</option><option>捐贈發票</option></select></div>
          </div>
        </div>
        <aside>
          <div class="panel" style="position:sticky;top:100px">
            <h2>訂單內容</h2>
            ${items.map(({p,q,f,price})=>`<div class="sum-row"><span>${esc(p.name)}${f&&flavorsOf(p).length>1?'・'+esc(f.name):''} × ${q}</span><span class="num">$${money(price*q)}</span></div>`).join('')}
            <hr style="border:0;border-top:1px dashed var(--line);margin:14px 0">
            <div class="sum-row"><span>小計</span><span class="num">$${money(subtotal())}</span></div>
            <div class="sum-row"><span>運費</span><span class="num" id="shipFee"></span></div>
            <div class="sum-row total"><span>合計</span><span class="num" id="grand"></span></div>
            <button class="btn btn-rose btn-block" type="submit">前往付款</button>
            <div class="secure"><svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>付款由綠界科技處理，全程 HTTPS 加密，本站不儲存卡號</div>
          </div>
        </aside>
      </form>
    </div></div>`;
  };
  function feeFor(k){ const s=D.shipping[k], sub=subtotal(); if(!s) return 0; return s.freeOver&&sub>=s.freeOver?0:s.fee; }
  function updateCheckout(){
    const f=$('#coForm'); if(!f) return;
    $$('[data-fee]').forEach(el=>{const v=feeFor(el.dataset.fee); el.textContent=v?`$${v}`:'免運';});
    const k=(f.querySelector('[name=ship]:checked')||{}).value; ss.set('bdm-ship',k);
    const fee=feeFor(k); $('#shipFee').textContent=fee?`$${fee}`:'免運'; $('#grand').textContent=`$${money(subtotal()+fee)}`;
    $('#addrField').hidden = (k==='pickup'||k==='keep');
  }
  document.addEventListener('change',e=>{ if(e.target.name==='ship') updateCheckout();
    if(e.target.name==='flv'){ const p=byId(CUR.arg); $('#pdPrice').textContent=money(priceOf(p,e.target.value)); } });
  document.addEventListener('submit',e=>{
    if(e.target.id!=='coForm') return; e.preventDefault();
    const tel=$('#f-tel').value.trim(), name=$('#f-name').value.trim();
    if(!name){ $('#f-name').focus(); return toast('請填寫姓名'); }
    if(!/^09\d{8}$/.test(tel)){ $('#f-tel').focus(); return toast('手機格式是 09 開頭共 10 碼'); }
    toast('原型展示：正式版會在這裡建立訂單並導向綠界付款頁');
  });

  // 會員：LINE 登入 → 手機 → 簡訊驗證碼 → 帶入門市會員資料（原型以示意資料展示）
  V.member = () => {
    setMeta('會員中心｜貝多媽媽');
    const st=ss.get('bdm-auth',{step:'login'}), m=D.demoMember;
    const head=`<div class="auth-mark">${LOGO_MARK}</div>`;
    if(st.step==='login') return `<div class="page"><div class="wrap auth">${head}<h1>會員登入</h1><p style="color:var(--ink-2)">門市會員第一次登入，驗證手機後會自動帶入店裡的資料</p>
      <div class="panel"><button class="btn btn-line btn-block" data-auth="line">使用 LINE 登入</button>
      <p class="hint" style="text-align:center;margin:14px 0 0">我們只會取得你的 LINE 顯示名稱與識別碼，不會取得好友名單或聊天內容</p></div></div></div>`;
    if(st.step==='phone') return `<div class="page"><div class="wrap auth">${head}<h1>驗證手機號碼</h1><p style="color:var(--ink-2)">用來比對你在林口門市的會員資料</p>
      <div class="panel"><div class="field"><label for="a-tel">手機號碼</label><input id="a-tel" type="tel" inputmode="numeric" placeholder="09xxxxxxxx" maxlength="10" autocomplete="tel"></div>
      <button class="btn btn-rose btn-block" data-auth="send">傳送簡訊驗證碼</button>
      <p class="hint" style="margin:12px 0 0">驗證碼 5 分鐘內有效。同一支號碼每小時最多傳送 3 次。</p></div></div></div>`;
    if(st.step==='otp') return `<div class="page"><div class="wrap auth">${head}<h1>輸入驗證碼</h1><p style="color:var(--ink-2)">已傳送到 ${esc(st.tel.slice(0,4))}***${esc(st.tel.slice(-3))}</p>
      <div class="panel"><div class="otp">${Array.from({length:6},(_,i)=>`<input inputmode="numeric" maxlength="1" aria-label="第 ${i+1} 碼" data-otp="${i}">`).join('')}</div>
      <p class="hint" style="text-align:center">原型展示用驗證碼：123456</p>
      <button class="btn btn-rose btn-block" data-auth="verify" style="margin-top:10px">確認</button></div></div></div>`;
    return `<div class="page"><div class="wrap">
      <div class="crumb"><a href="./">首頁</a> / 會員中心</div>
      <h1>嗨，${esc(m.name)}</h1><p style="color:var(--ink-2);margin:0 0 26px">已連結林口門市會員（${esc(m.level)}，${esc(m.since)} 加入）。資料每天與門市系統同步。</p>
      <div class="dash">
        <div class="panel"><h2>寄餐餘額</h2>${m.keep.map(k=>`<div class="balance"><div class="row"><b>${esc(k.item)}</b><span class="left">${k.left}<small style="font-size:13px"> / ${k.total} 包</small></span></div><div class="bar"><i style="width:${k.left/k.total*100}%"></i></div><div class="hint" style="margin-top:6px">到期 ${esc(k.exp)}・來店領取時出示會員條碼</div></div>`).join('')}</div>
        <div class="panel"><h2>會員點數</h2><div class="stat">${m.points}<small style="font-size:16px"> 點</small></div><p class="hint">1 點折 1 元，門市與官網通用</p>
          <h2 style="margin-top:22px">最近消費</h2><table class="t"><tr><th>日期</th><th>單號</th><th>通路</th><th style="text-align:right">金額</th></tr>
          ${m.orders.map(o=>`<tr><td>${esc(o.date)}</td><td>${esc(o.no)}</td><td>${esc(o.where)}</td><td style="text-align:right" class="num">$${money(o.amount)}</td></tr>`).join('')}</table></div>
      </div>
      <p style="margin-top:22px"><button class="btn btn-ghost btn-sm" data-auth="logout">登出</button></p>
    </div></div>`;
  };
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-auth]'); if(!b) return;
    const a=b.dataset.auth;
    if(a==='line'){ ss.set('bdm-auth',{step:'phone'}); toast('原型：正式版會跳轉 LINE 授權頁'); }
    if(a==='send'){ const t=$('#a-tel').value.trim(); if(!/^09\d{8}$/.test(t)) return toast('手機格式是 09 開頭共 10 碼'); ss.set('bdm-auth',{step:'otp',tel:t}); }
    if(a==='verify'){ const code=$$('[data-otp]').map(i=>i.value).join(''); if(code!=='123456') return toast('驗證碼不正確'); ss.set('bdm-auth',{step:'done'}); toast('已連結門市會員資料'); }
    if(a==='logout'){ ss.set('bdm-auth',{step:'login'}); }
    route();
  });
  document.addEventListener('input',e=>{ const i=e.target.closest('[data-otp]'); if(i){ i.value=i.value.replace(/\D/g,'').slice(0,1); if(i.value&&i.nextElementSibling) i.nextElementSibling.focus(); }});

  V.store = () => { setMeta('芽米寶貝林口門市 地址電話｜貝多媽媽', '芽米寶貝林口門市位於新北市林口區文化三路一段468號，提供芽米寶貝副食品現貨、寄餐服務、林口外送與哺乳室。'); return `<div class="page" style="padding:0">${V.storeSec()}</div>`; };
  V.notfound = () => { setMeta('找不到這一頁｜貝多媽媽'); return `<div class="page"><div class="wrap auth"><div class="auth-mark">${LOGO_MARK}</div><h1>找不到這一頁</h1><a class="btn btn-rose" href="./">回首頁</a></div></div>`; };

  /* ───────── SEO（原型；正式版由伺服器端輸出）───────── */
  const baseTitle=document.title, baseDesc=$('meta[name=description]').content;
  const SITE='https://beedoo.com.tw/mama/';
  function setMeta(t,d){ document.title=t||baseTitle; $('meta[name=description]').content=d||baseDesc;
    const og=(p,v)=>{const m=$(`meta[property="${p}"]`); if(m) m.content=v;}; og('og:title',document.title); og('og:description',d||baseDesc); }
  function setCanonical(rel,noindex){
    const u=SITE+(rel||''); const c=$('link[rel=canonical]'); if(c) c.href=u; const o=$('meta[property="og:url"]'); if(o) o.content=u;
    let rb=$('meta[name=robots][data-page]'); if(noindex){ if(!rb){rb=document.createElement('meta');rb.name='robots';rb.dataset.page='1';document.head.appendChild(rb);} rb.content='noindex,follow'; } else if(rb) rb.remove();
  }
  function setProductLD(p){
    let s=$('#ld-product'); if(!s){s=document.createElement('script');s.type='application/ld+json';s.id='ld-product';document.head.appendChild(s);}
    s.textContent=JSON.stringify({"@context":"https://schema.org","@type":"Product",name:p.name,description:p.desc||'',brand:{"@type":"Brand",name:p.brand||'貝多媽媽'},
      offers:{"@type":"Offer",priceCurrency:"TWD",price:minMax(p)[0],availability:"https://schema.org/InStock",url:`${SITE}products/${p.id}/`,image:`${SITE}og.jpg`}});
  }

  /* ───────── 路由（真實網址，配合 <base href>；每頁預先產生靜態 HTML）───────── */
  const BASE_PATH = new URL(document.baseURI).pathname;
  let CUR = {r:'',arg:''};
  function parsePath(){
    let rel = location.pathname.startsWith(BASE_PATH) ? location.pathname.slice(BASE_PATH.length) : location.pathname.replace(/^\//,'');
    rel = rel.replace(/index\.html$/,'');
    const [r='',arg=''] = rel.split('/').filter(Boolean);
    return {r,arg,rel};
  }
  function route(){
    const {r,arg,rel}=CUR=parsePath();
    const view = !r? V.home() : r==='shop'? V.shop(arg) : r==='products'? V.product(arg) : r==='checkout'? V.checkout() : r==='member'? V.member() : r==='store'? V.store() : V.notfound();
    if(!r) setMeta();
    setCanonical(rel, r==='checkout'||r==='member'||view===null);
    if(r!=='products'){ const s=$('#ld-product'); if(s) s.remove(); }
    $('#app').innerHTML=view; openDrawer(false);
    $$('.nav a,.tabbar a').forEach(a=>{ const h=a.getAttribute('href'); a.classList.toggle('on', h===(rel||'./') || (h==='./'&&!r)); });
    updateCheckout(); tick(); reveal();
    const anchor=(location.hash.match(/^#(age|store)$/)||[])[1];
    if(anchor&&document.getElementById(anchor)){ $$('.rv').forEach(el=>el.classList.add('in')); requestAnimationFrame(()=>document.getElementById(anchor).scrollIntoView()); }
  }
  window.addEventListener('hashchange',()=>{ const m=location.hash.match(/^#(age|store)$/); const el=m&&document.getElementById(m[1]); if(el) el.scrollIntoView({behavior:'smooth'}); });

  /* ───────── 進場動畫 ───────── */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es=>es.forEach(en=>{ if(en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target);} }),{rootMargin:'0px 0px -8% 0px'}) : null;
  function reveal(){ $$('.rv:not(.in)').forEach((el,i)=>{ el.style.transitionDelay=`${Math.min(i%6,5)*60}ms`; io?io.observe(el):el.classList.add('in'); }); }

  window.addEventListener('scroll',()=>$('.hdr').classList.toggle('scrolled',scrollY>8),{passive:true});
  // 點 logo 重播動畫
  $('.brand').addEventListener('mouseenter',()=>{const s=$('.brand svg'); s.classList.remove('play'); void s.getBoundingClientRect(); s.classList.add('play');});

  saveCart(); route();
})();
