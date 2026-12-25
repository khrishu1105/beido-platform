/* 商品插畫（原型用，正式上線換成實拍照片）
 * 每張都帶 logo 的「豆豆眼」表情，維持品牌一致
 */
(function(){
  const R='#E26C78', RD='#C9505D', I='#4A2B30', W='#FFFFFF', B='#F6C65B', M='#7FC79B', S='#8FB2EE', C='#FFF8F1';
  const face=(x,y,s=1)=>`<g fill="${I}"><circle cx="${x-7*s}" cy="${y}" r="${2.6*s}"/><circle cx="${x+7*s}" cy="${y}" r="${2.6*s}"/><path d="M${x-3.5*s} ${y+5*s}q${3.5*s} ${3.5*s} ${7*s} 0" stroke="${I}" stroke-width="${1.8*s}" fill="none" stroke-linecap="round"/></g><g fill="${R}" opacity=".35"><circle cx="${x-13*s}" cy="${y+5*s}" r="${3*s}"/><circle cx="${x+13*s}" cy="${y+5*s}" r="${3*s}"/></g>`;
  const steam=`<g stroke="${W}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".9"><path class="stm" d="M46 30q-6-8 0-16"/><path class="stm" d="M60 28q-6-8 0-16"/><path class="stm" d="M74 30q-6-8 0-16"/></g>`;
  const A={
    bowl:`${steam}<ellipse cx="60" cy="50" rx="38" ry="8" fill="${C}"/><g fill="${W}"><circle cx="44" cy="48" r="3"/><circle cx="58" cy="46" r="3"/><circle cx="72" cy="49" r="3"/></g><path d="M22 50h76a38 38 0 0 1-76 0z" fill="${W}"/><path d="M22 50h76a38 38 0 0 1-2 12H24a38 38 0 0 1-2-12z" fill="${R}"/>${face(60,74)}<rect x="44" y="94" width="32" height="8" rx="4" fill="${W}"/>`,
    puree:`<path d="M84 18l-30 44" stroke="${I}" stroke-width="5" stroke-linecap="round"/><ellipse cx="88" cy="14" rx="8" ry="5" fill="${B}" transform="rotate(-55 88 14)"/><rect x="30" y="44" width="60" height="58" rx="18" fill="${W}"/><rect x="30" y="44" width="60" height="16" rx="8" fill="${B}"/>${face(60,80)}`,
    rice:`<rect x="18" y="46" width="84" height="56" rx="16" fill="${W}"/><path d="M26 52c6-18 62-18 68 0z" fill="${C}"/><g fill="${M}"><circle cx="44" cy="44" r="5"/><circle cx="76" cy="44" r="5"/></g><circle cx="60" cy="40" r="6" fill="${B}"/>${face(60,76)}`,
    box:`<rect x="20" y="40" width="80" height="62" rx="12" fill="${W}"/><rect x="20" y="40" width="80" height="18" rx="8" fill="${R}"/><rect x="54" y="40" width="12" height="62" fill="${R}" opacity=".9"/><path d="M60 40c-14-18-30-8-18 0zM60 40c14-18 30-8 18 0z" fill="${RD}"/>${face(60,82,.9)}`,
    cracker:`<circle cx="44" cy="64" r="28" fill="${C}" stroke="${W}" stroke-width="5"/><circle cx="74" cy="58" r="28" fill="${W}"/><g fill="${B}" opacity=".6"><circle cx="64" cy="48" r="2.4"/><circle cx="84" cy="50" r="2.4"/><circle cx="80" cy="70" r="2.4"/></g>${face(74,60,.9)}`,
    stick:`<g transform="rotate(-18 60 60)"><rect x="34" y="16" width="14" height="88" rx="7" fill="${M}"/><rect x="54" y="12" width="14" height="92" rx="7" fill="${W}"/><rect x="74" y="20" width="14" height="84" rx="7" fill="${M}"/></g>${face(60,64,.8)}`,
    jar:`<rect x="30" y="26" width="60" height="14" rx="6" fill="${B}"/><rect x="26" y="38" width="68" height="64" rx="18" fill="${W}"/><rect x="38" y="58" width="44" height="22" rx="8" fill="${C}"/>${face(60,68,.8)}`,
    cake:`<path d="M24 56l36-18 36 18v34l-36 16-36-16z" fill="${W}"/><path d="M24 56l36 16 36-16-36-18z" fill="${C}"/><path d="M60 72v34" stroke="${C}" stroke-width="3"/><g fill="${M}"><circle cx="50" cy="54" r="3"/><circle cx="66" cy="50" r="3"/></g>${face(42,82,.8)}`,
    patty:`<ellipse cx="60" cy="88" rx="46" ry="12" fill="${W}"/><ellipse cx="60" cy="68" rx="34" ry="22" fill="#B8735A"/><ellipse cx="60" cy="62" rx="34" ry="20" fill="#C98668"/>${face(60,62,.9).replaceAll(I,W)}`,
    bottle:`<rect x="46" y="14" width="28" height="14" rx="5" fill="${R}"/><path d="M42 30h36l6 14v50a12 12 0 0 1-12 12H48a12 12 0 0 1-12-12V44z" fill="${W}"/><rect x="38" y="56" width="44" height="28" rx="6" fill="${B}"/>${face(60,68,.8)}`,
    drink:`<path d="M70 10l-6 30" stroke="${R}" stroke-width="5" stroke-linecap="round"/><path d="M36 36h48l-6 64a8 8 0 0 1-8 7H50a8 8 0 0 1-8-7z" fill="${W}"/><path d="M38 56h44l-4 44a8 8 0 0 1-8 7H50a8 8 0 0 1-8-7z" fill="${C}"/><g fill="${W}" stroke="${M}" stroke-width="2"><circle cx="52" cy="64" r="4"/><circle cx="66" cy="72" r="3"/></g>${face(60,84,.8)}`,
    pot:`${steam}<rect x="18" y="44" width="84" height="10" rx="5" fill="${R}"/><path d="M24 54h72v26a22 22 0 0 1-22 22H46a22 22 0 0 1-22-22z" fill="${W}"/><rect x="10" y="60" width="14" height="8" rx="4" fill="${W}"/><rect x="96" y="60" width="14" height="8" rx="4" fill="${W}"/>${face(60,76)}`,
    goods:`<ellipse cx="60" cy="96" rx="30" ry="7" fill="${S}"/><path d="M20 52h80a40 40 0 0 1-80 0z" fill="${W}"/><path d="M20 52h80" stroke="${S}" stroke-width="6" stroke-linecap="round"/>${face(60,70)}`,
    fish:`${steam}<path d="M22 50h76a38 38 0 0 1-76 0z" fill="${W}"/><path d="M22 50h76a38 38 0 0 1-2 12H24a38 38 0 0 1-2-12z" fill="${S}"/><path d="M44 42c8-10 24-10 32 0-8 8-24 8-32 0zM76 42l10-7v14z" fill="${W}" stroke="${S}" stroke-width="2"/>${face(60,76)}<rect x="44" y="94" width="32" height="8" rx="4" fill="${W}"/>`,
    noodle:`<path d="M22 54h76a38 38 0 0 1-76 0z" fill="${W}"/><g stroke="${B}" stroke-width="5" fill="none" stroke-linecap="round"><path d="M36 54c4-14 10-14 12 0M50 54c4-16 12-16 14 0M66 54c4-14 10-14 12 0"/></g><path d="M86 14L56 50M96 20L64 52" stroke="${I}" stroke-width="4" stroke-linecap="round"/>${face(60,76)}`,
    dumpling:`<path d="M18 78c0-26 20-42 42-42s42 16 42 42z" fill="${W}"/><path d="M30 46q6 6 12 0q6 6 12 0q6 6 12 0q6 6 12 0q6 6 12 0" stroke="${C}" stroke-width="4" fill="none"/><ellipse cx="60" cy="86" rx="46" ry="8" fill="${C}"/>${face(60,64)}`,
    berry:`<path d="M60 102c-26-10-36-30-30-50 6-16 22-18 30-8 8-10 24-8 30 8 6 20-4 40-30 50z" fill="${R}"/><path d="M48 30c6 6 18 6 24 0l-6-12-6 6-6-6z" fill="${M}"/><g fill="${B}"><circle cx="44" cy="62" r="2"/><circle cx="76" cy="62" r="2"/><circle cx="60" cy="88" r="2"/></g>${face(60,70).replaceAll(I,W)}`,
    bagel:`<circle cx="60" cy="62" r="38" fill="#D9A066"/><circle cx="60" cy="58" r="36" fill="#E8B77D"/><circle cx="60" cy="58" r="11" fill="${C}"/><g fill="${W}" opacity=".8"><ellipse cx="38" cy="40" rx="3" ry="1.6"/><ellipse cx="82" cy="44" rx="3" ry="1.6"/><ellipse cx="76" cy="80" rx="3" ry="1.6"/></g>${face(60,82,.8)}`,
    bun:`<path d="M20 86c0-30 18-50 40-50s40 20 40 50z" fill="${W}"/><path d="M54 38q6-10 12 0" stroke="${C}" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="16" y="84" width="88" height="10" rx="5" fill="${C}"/>${face(60,66)}`,
    bag:`<path d="M42 40v-8a18 18 0 0 1 36 0v8" stroke="${I}" stroke-width="5" fill="none"/><rect x="24" y="38" width="72" height="66" rx="16" fill="${W}"/><rect x="24" y="38" width="72" height="20" rx="10" fill="${S}"/><circle cx="44" cy="44" r="7" fill="#C9A27E"/><circle cx="76" cy="44" r="7" fill="#C9A27E"/>${face(60,80)}`,
    spoon:`<g transform="rotate(30 60 60)"><ellipse cx="60" cy="34" rx="18" ry="24" fill="${W}"/><rect x="54" y="52" width="12" height="56" rx="6" fill="${B}"/></g>${face(52,38,.75)}`
  };
  const bg={cny:'#FBE3E5',meal:'#FFF3D3',adv:'#E6EEFC',snack:'#E2F4E8',mama:'#F6EDE3'};
  window.ART=(type)=>`<svg class="art" viewBox="0 0 120 120" aria-hidden="true">${A[type]||A.box}</svg>`;
  window.ARTBG=(cat)=>bg[cat]||'#FFF3D3';
  // 裝飾用雲朵
  window.CLOUD=`<svg viewBox="0 0 200 110" fill="#fff" aria-hidden="true"><path d="M50 100a40 40 0 0 1 2-80 50 50 0 0 1 92 4 38 38 0 0 1 6 76z"/></svg>`;
})();
