// Player guide page renderer (from crab-adventures-site guides/guides.js). Reads guides.json
// beside the page. Schema: guides/README.md in the game template.
{
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const img=(f,a)=>f?`<img src="img/${esc(f)}" alt="${esc(a)}" loading="lazy">`:'';
const first=m=>(m.shots&&m.shots.length?m.shots[m.shots.length>1?1:0][0]:'');
const slug=m=>m.id.replace(/[^a-z0-9-]/g,'');
let G;
const item=i=>`<div class="item${i.img?'':' noimg'}">${i.img?`<div class="thumb">${img(i.img,i.name)}</div>`:''}<div><b>${esc(i.name)}</b><p>${esc(i.text)}</p></div></div>`;
const cats=ss=>ss.map(s=>`<div class="cat"><h3>${esc(s.name)}</h3><div class="items">${s.items.map(item).join('')}</div></div>`).join('');
function home(){return `<h2 class="big">Pick a game type</h2><p class="lead">${esc(G.intro)}</p><div class="pick">${G.modes.map(m=>`<a href="#${slug(m)}">${img(first(m),m.name)}<div><b>${esc(m.name)}</b><span>${esc(m.genre)}</span></div></a>`).join('')}</div>`}
function mode(m,i){const n=G.modes.length,prev=G.modes[(i+n-1)%n],next=G.modes[(i+1)%n];
 return `<section class="mode" id="sec-${slug(m)}"><span class="genre">${esc(m.genre)}</span><h2 class="big">${esc(m.name)}</h2><p class="lead">${esc(m.what)}</p>
 <div class="gallery" id="gal-${slug(m)}">${(m.shots||[]).map(s=>`<figure>${img(s[0],s[1])}<figcaption>${esc(s[1])}</figcaption></figure>`).join('')}</div>
 <div class="gnav">${(m.shots||[]).length>1?`<button data-g="${slug(m)}" data-d="-1" aria-label="Previous picture">◀</button><button data-g="${slug(m)}" data-d="1" aria-label="Next picture">▶</button>`:''}</div>
 <div class="facts"><div class="fact"><h4>How to win or lose</h4><p class="win"><b>Win:</b> ${esc(m.goal.win)}</p><p class="lose"><b>Lose:</b> ${esc(m.goal.lose)}</p></div>
 <div class="fact"><h4>Controls</h4><p><b>Keyboard:</b> ${esc(m.controls.desktop)}</p><p><b>Phone:</b> ${esc(m.controls.phone)}</p></div></div>
 ${cats(m.sections)}
 <div class="two"><div class="box tips"><h3>Tips</h3><ul>${m.tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>
 <div class="box recipe"><h3>To build a game like this, you need</h3><ul>${m.recipe.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div></div>
 <p><a class="top" href="#${slug(prev)}">◀ ${esc(prev.name)}</a> &nbsp; <a class="top" href="#${slug(next)}">${esc(next.name)} ▶</a> &nbsp; <a class="top" href="#all">All game types</a></p></section>`}
function show(){const h=location.hash.slice(1);const found=G.modes.find(m=>slug(m)===h);
 document.getElementById('home').style.display=found?'none':'block';
 document.querySelectorAll('section.mode').forEach(s=>s.classList.toggle('on',!!(found&&s.id==='sec-'+h)));
 document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+(found?h:'all')));
 const on=document.querySelector('#nav a.on');if(on)on.scrollIntoView({block:'nearest',inline:'center'});if(found)document.getElementById('main').scrollIntoView({block:'start'})}
fetch('guides.json').then(r=>r.json()).then(g=>{G=g;
 if(G.title){document.title=G.title;document.getElementById('h1').textContent=G.title}if(G.intro)document.getElementById('intro').textContent=G.intro;
 document.getElementById('collage').innerHTML=G.modes.slice(0,9).map(m=>img(first(m),m.name)).join('');
 document.getElementById('nav').innerHTML=`<a href="#all">All</a>`+G.modes.map(m=>`<a href="#${slug(m)}"><kbd>${esc(m.key)}</kbd>${esc(m.name)}</a>`).join('');
 document.getElementById('main').innerHTML=`<div id="home">${home()}</div>`+G.modes.map(mode).join('');
 const s=G.shared;if(s)document.getElementById('shared').innerHTML=`<div class="wrap"><h2 class="big">${esc(s.name)}</h2><p class="lead">${esc(s.text)}</p>${cats(s.sections)}</div>`;
 document.getElementById('main').addEventListener('click',e=>{const b=e.target.closest('button[data-g]');if(!b)return;const gal=document.getElementById('gal-'+b.dataset.g),w=gal.firstElementChild.getBoundingClientRect().width+12;gal.scrollBy({left:w*(+b.dataset.d),behavior:'smooth'})});
 addEventListener('keydown',e=>{const s=document.querySelector('section.mode.on .gallery');if(!s||e.target.closest('input,textarea'))return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const w=s.firstElementChild.getBoundingClientRect().width+12;s.scrollBy({left:e.key==='ArrowRight'?w:-w,behavior:'smooth'})}});
 addEventListener('hashchange',show);show();
}).catch(()=>{document.getElementById('main').innerHTML='<p>The guide text (guides.json) did not load.</p>'});
}
