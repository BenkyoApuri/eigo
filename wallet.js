/* 全科目共通のポイント口座（BenkyoApuri）
   ・各分野は今までどおり自分の分野でポイントをためる（つづけた日数・ボーナス・相棒・ごほうびも分野ごと）。
   ・口座の残り ＝ 全分野でためた累計の合計 − 今までに分野ごとに引き出した分 − 口座から引き出した分。
   ・引き出しは口座からだけ。履歴は localStorage「benkyo_wallet_v1」に保存（最大100件）。
   ・同じ github.io の上にある英語・理科・数学のアプリが同じ口座を見る（同じ端末・同じブラウザの中だけ）。
   中身を変えたら、3つのアプリの wallet.js を同じものにそろえ、各 sw.js の VERSION を変える。 */
(function(){
  const WKEY = 'benkyo_wallet_v1';
  const td = (d=new Date()) => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const pd = s => { const [y,m,dd] = s.split('-').map(Number); return new Date(y,m-1,dd) };
  const dayPt = n => n%7===0 ? 4+n/7 : (n>=3 ? 2 : 1);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const get = k => { try { return JSON.parse(localStorage.getItem(k)) } catch(e) { return null } };
  const sumUsed = S => ((S && S.used) || []).reduce((a,u) => a + (Math.floor(+u.n) || 0), 0);
  // 日ごとの記録（days）から累計を出す（理科・数学のアプリと同じ数え方）
  const fromDays = S => {
    if (!S || !S.days) return 0;
    const ds = Object.keys(S.days).filter(d => S.days[d] && /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    let tot = 0, st = 0, prev = null;
    for (const d of ds) { st = prev && Math.round((pd(d)-pd(prev))/864e5) === 1 ? st+1 : 1; tot += dayPt(st); prev = d }
    return tot;
  };
  const SUBJ = [
    {key:'kjuken_english_mobile_v2', k:'英語', n:'単語',  earned: S => (Math.floor(+S.pts)||0) + sumUsed(S)},
    {key:'kyotsu_read_v2',           k:'英語', n:'長文',  earned: S => Math.floor(+S.total) || ((Math.floor(+S.pts)||0) + sumUsed(S))},
    {key:'chemGoal10',               k:'理科', n:'化学',  earned: fromDays},
    {key:'bioGoal10',                k:'理科', n:'生物',  earned: fromDays},
    {key:'physGoal10',               k:'理科', n:'物理',  earned: fromDays},
    {key:'sugaku1A2',                k:'数学', n:'数学ⅠA', earned: fromDays},
    {key:'sugaku2BC',                k:'数学', n:'数学ⅡBC', earned: fromDays},
  ];
  function wal(){ const w = get(WKEY); return (w && Array.isArray(w.used)) ? w : {v:1, used:[]} }
  function saveWal(w){ try { localStorage.setItem(WKEY, JSON.stringify(w)) } catch(e) {} }
  function parts(){ return SUBJ.map(s => { const S = get(s.key); return {k:s.k, n:s.n, has:!!S, earned: S ? s.earned(S) : 0, old: S ? sumUsed(S) : 0, oldList: (S && S.used) || []} }) }
  function earned(){ return parts().reduce((a,p) => a + p.earned, 0) }
  function balance(){ const P = parts(); return Math.max(0, P.reduce((a,p) => a + p.earned - p.old, 0) - sumUsed(wal())) }
  // 今までに分野ごとに引き出した分も含めた、使ったポイントの一覧（古い順）
  function allUsed(){
    const L = [];
    parts().forEach(p => p.oldList.forEach(u => L.push({d:String(u.d).slice(0,10), n:Math.floor(+u.n)||0, from:p.n})));
    wal().used.forEach(u => L.push({d:String(u.d).slice(0,10), n:Math.floor(+u.n)||0, from:'口座'}));
    return L.filter(u => u.n > 0).sort((a,b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  }
  function histText(n){ const h = allUsed().slice(-(n||5)); return h.length ? h.map(u => `${u.d.slice(5)} ${u.n}pt`).join('、') : '' }

  // ---------- 引き出しの画面（アプリの中に重ねて出す。alert・confirm は使わない） ----------
  const CSS = `.wl-ov{position:fixed;inset:0;z-index:9999;background:rgba(10,16,30,.55);display:flex;align-items:flex-end;justify-content:center;font:16px/1.6 system-ui,"Hiragino Sans","Noto Sans JP",sans-serif}
.wl-p{background:#fff;color:#18202e;width:100%;max-width:520px;border-radius:20px 20px 0 0;padding:20px 18px calc(22px + env(safe-area-inset-bottom));box-shadow:0 -6px 30px rgba(0,0,0,.25)}
@media (prefers-color-scheme:dark){.wl-p{background:#1a2130;color:#e6ebf5}.wl-in{background:#0f1420!important;color:#e6ebf5!important}}
.wl-tag{display:inline-block;font-size:13px;font-weight:700;color:#b45309;background:#fde7c8;border-radius:99px;padding:2px 10px}
.wl-p h2{margin:10px 0 4px;font-size:22px}.wl-big{font-size:40px;font-weight:800;margin:4px 0}
.wl-in{width:7em;font:700 28px/1.2 inherit;padding:8px 10px;border:2px solid #cbd5e1;border-radius:12px;margin-right:6px}
.wl-err{color:#d33;font-weight:700;margin:8px 0 0}.wl-row{display:flex;gap:10px;margin-top:16px}
.wl-b{flex:1;min-height:50px;border:0;border-radius:14px;font:700 17px inherit;background:#e8682a;color:#fff}
.wl-b.g{background:#e5e7eb;color:#18202e}.wl-b:disabled{opacity:.45}
.wl-note{font-size:13px;opacity:.75;margin-top:10px}`;
  function ensureCss(){ if (!document.getElementById('wl-css')) { const s = document.createElement('style'); s.id = 'wl-css'; s.textContent = CSS; document.head.appendChild(s) } }
  function open(onDone){
    ensureCss();
    document.querySelectorAll('.wl-ov').forEach(x => x.remove());
    const ov = document.createElement('div'); ov.className = 'wl-ov'; document.body.appendChild(ov);
    const close = () => { ov.remove(); if (typeof onDone === 'function') { try { onDone() } catch(e) {} } };
    const ask = (err, val) => {
      const b = balance();
      ov.innerHTML = `<div class="wl-p"><span class="wl-tag">ポイント口座</span><h2>いくら引き出す？</h2><p>いま <b>${b}pt</b> あります（全科目の合計）。</p>
        <div><input class="wl-in" id="wlN" type="number" inputmode="numeric" min="1" max="${b}" value="${val||''}" placeholder="0"><b style="font-size:20px">pt</b></div>
        ${err ? `<p class="wl-err">${esc(err)}</p>` : ''}
        <div class="wl-row"><button class="wl-b" id="wlGo">引き出す</button><button class="wl-b g" id="wlNo">やめる</button></div>
        ${histText(5) ? `<p class="wl-note">最近つかったポイント：${esc(histText(5))}</p>` : ''}</div>`;
      const go = () => { const raw = ov.querySelector('#wlN').value.trim(); const n = Math.floor(+raw);
        if (!raw || !Number.isFinite(n) || n < 1) return ask('1以上の数を入れてね', raw);
        if (n > b) return ask(`${b}pt までしか引き出せないよ`, raw);
        confirmStep(n) };
      ov.querySelector('#wlGo').onclick = go;
      ov.querySelector('#wlNo').onclick = close;
      ov.querySelector('#wlN').addEventListener('keydown', e => { if (e.key === 'Enter') go() });
    };
    const confirmStep = n => {
      const b = balance();
      ov.innerHTML = `<div class="wl-p"><span class="wl-tag">ポイント口座</span><h2>${n}pt 引き出します</h2><p>のこりは <b>${b}pt → ${b-n}pt</b> になります。いい？</p>
        <div class="wl-row"><button class="wl-b" id="wlOk">引き出す</button><button class="wl-b g" id="wlBack">もどる</button></div></div>`;
      ov.querySelector('#wlBack').onclick = () => ask('', n);
      ov.querySelector('#wlOk').onclick = () => {
        if (n > balance()) return ask(`${balance()}pt までしか引き出せないよ`, n);
        const w = wal(); w.used.push({d:td(), n, left: balance()-n}); if (w.used.length > 100) w.used = w.used.slice(-100); saveWal(w);
        ov.innerHTML = `<div class="wl-p" style="text-align:center"><div style="font-size:48px">🎁</div><h2>${n}pt 引き出しました</h2><p>のこり <b>${balance()}pt</b></p>
          <div class="wl-row"><button class="wl-b" id="wlEnd">とじる</button></div></div>`;
        ov.querySelector('#wlEnd').onclick = close;
      };
    };
    ask('');
  }

  // ---------- メニュー用：口座のまとめ ----------
  function code(){ return 'WL1:' + btoa(unescape(encodeURIComponent(JSON.stringify(wal())))) }
  function load(txt){
    const m = String(txt).match(/WL1:([A-Za-z0-9+/=]+)/); if (!m) return false;
    try { const p = JSON.parse(decodeURIComponent(escape(atob(m[1])))); if (!p || !Array.isArray(p.used)) return false;
      saveWal({v:1, used: p.used.filter(u => u && Number.isFinite(+u.n) && +u.n > 0).slice(-100).map(u => ({d:String(u.d).slice(0,10), n:Math.floor(+u.n), left:Math.max(0, Math.floor(+u.left||0))}))}); return true } catch(e) { return false }
  }
  function box(el){
    if (!el) return;
    const P = parts(), b = balance(), h = histText(5);
    el.innerHTML = `<div class="wl-box"><div class="wl-top"><div><div class="wl-lb">ポイント口座（全科目）</div><div class="wl-bal">${b}<small>pt</small></div></div>
      <button class="wl-use" ${b < 1 ? 'disabled' : ''}>ポイントをつかう</button></div>
      <div class="wl-sub">これまでにためた合計 ${earned()}pt</div>
      ${h ? `<div class="wl-sub">最近つかったポイント：${esc(h)}</div>` : ''}
      <details class="wl-det"><summary>分野ごとにためたポイント</summary><div class="wl-grid">${P.map(p => `<span>${esc(p.n)}</span><b>${p.earned}pt</b>`).join('')}</div></details>
      <details class="wl-det"><summary>口座の控え（別の端末に移すとき）</summary>
        <p class="wl-sub">下の文字をコピーして保存しておくと、別の端末で「読み込む」に貼って口座の引き出し履歴を移せます（各分野の記録は、各分野の記録画面の控えで移してください）。</p>
        <textarea class="wl-ta" readonly>${code()}</textarea><button class="wl-sm wl-cp">コピー</button>
        <textarea class="wl-ta wl-paste" placeholder="ここに口座の控えを貼る"></textarea><button class="wl-sm wl-ld">読み込む</button><span class="wl-msg"></span></details></div>`;
    el.querySelector('.wl-use').onclick = () => open(() => box(el));
    el.querySelector('.wl-cp').onclick = async () => { const t = el.querySelector('.wl-ta'); try { await navigator.clipboard.writeText(t.value); el.querySelector('.wl-msg').textContent = 'コピーしました' } catch(e) { t.select(); el.querySelector('.wl-msg').textContent = '選んだ文字を長押しでコピーしてください' } };
    el.querySelector('.wl-ld').onclick = () => { const ok = load(el.querySelector('.wl-paste').value); if (ok) { box(el) } else { el.querySelector('.wl-msg').textContent = '読み込めませんでした。全部コピーされているか確認してください。' } };
  }
  window.PTW = {balance, earned, parts, allUsed, histText, open, box, code, load};
})();
