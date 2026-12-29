import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getFirestore, collection, doc, addDoc, updateDoc, deleteDoc, setDoc, onSnapshot, query, orderBy, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import config from './config.js';
const app = initializeApp(config), db = getFirestore(app), auth = getAuth(app);
const $ = i => document.getElementById(i);
const el = (tag, text = '', cls = '') => { const n = document.createElement(tag); n.textContent = text; n.className = cls; return n; };
const aviso = t => { $('msg').textContent = t; scrollTo(0, 0); };
const error = e => aviso('Error: ' + e.message);
document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
  document.querySelectorAll('main>section').forEach(s => s.hidden = s.id !== b.dataset.v); aviso('');
});

let preguntas = ['¿Por qué quieres ser mecánico?', '¿Qué experiencia tienes?'];
function pintarPreguntas() {
  $('preg').replaceChildren(...preguntas.map(p => { const l = el('label', p), i = el('textarea'); i.required = true; i.maxLength = 900; i.dataset.p = p; l.append(i); return l; }));
  $('qs').value = preguntas.join('\n');
}
pintarPreguntas();
onSnapshot(doc(db, 'config', 'preguntas'), s => { if (s.exists()) { preguntas = s.data().lista; pintarPreguntas(); } }, error);
onSnapshot(doc(db, 'config', 'ranking'), s => {
  const d = s.data() || {};
  $('rk').replaceChildren(...[['Esta semana', d.semana], ['Histórico', d.total]].map(([t, l = []]) => {
    const c = el('section', '', 'card'); c.append(el('h3', t), ...l.map((m, i) => el('div', `#${i + 1} ${m.nombre} — $${m.dinero.toLocaleString()} · ${m.facturas} facturas · ${m.horas} h`))); return c;
  }));
}, error);

async function enviar(form, hacer) {
  const b = form.querySelector('button'); b.disabled = true;
  try { await hacer(Object.fromEntries(new FormData(form))); form.reset(); aviso('✅ Enviado correctamente.'); } catch (e) { error(e); }
  b.disabled = false;
}
$('fa').onsubmit = e => { e.preventDefault(); enviar(e.target, d => addDoc(collection(db, 'aplicaciones'), {
  ...d, respuestas: [...$('preg').querySelectorAll('textarea')].map(i => ({ p: i.dataset.p, r: i.value })),
  estado: 'pendiente', avisado: false, creado: serverTimestamp() })); };

async function comprimir(file) {
  if (!file) return '';
  const img = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.8, 0.6, 0.4, 0.25]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 850000) return u; }
  throw new Error('La foto es demasiado grande.');
}
$('fr').onsubmit = e => { e.preventDefault(); enviar(e.target, async d => {
  const foto = await comprimir($('foto').files[0]);
  if (!foto && !d.enlace) throw new Error('Sube una foto o pega un enlace.');
  await addDoc(collection(db, 'reportes'), { ...d, foto, avisado: false, creado: serverTimestamp() });
}); };

const boton = (t, fn, cls) => { const b = el('button', t, cls); b.onclick = () => fn().catch(error); return b; };
let cortar = [];
$('login').onsubmit = e => { e.preventDefault(); signInWithEmailAndPassword(auth, e.target.correo.value, e.target.clave.value).catch(error); };
$('salir').onclick = () => signOut(auth);
$('gq').onclick = () => setDoc(doc(db, 'config', 'preguntas'), { lista: $('qs').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 15) }).then(() => aviso('Preguntas guardadas.'), error);
onAuthStateChanged(auth, u => {
  cortar.forEach(f => f()); cortar = [];
  $('login').hidden = !!u; $('panel').hidden = !u;
  $('apps').replaceChildren(); $('reps').replaceChildren();
  if (!u) return;
  const lista = n => query(collection(db, n), orderBy('creado', 'desc'));
  cortar.push(onSnapshot(lista('aplicaciones'), s => $('apps').replaceChildren(...s.docs.map(x => {
    const a = x.data(), c = el('div', '', 'card');
    c.append(el('b', `${a.nombre} · ID ${a.idmta} · ${a.discord} — ${a.estado}${a.dm ? ' (privado: ' + a.dm + ')' : ''}`), ...a.respuestas.map(r => el('p', r.p + ' → ' + r.r)));
    const decidir = estado => () => updateDoc(x.ref, { estado, dm: 'pendiente' });
    if (a.estado === 'pendiente') c.append(boton('Aceptar', decidir('aceptada')), ' ', boton('Rechazar', decidir('rechazada'), 'r'));
    c.append(' ', boton('Borrar', () => deleteDoc(x.ref)));
    return c;
  })), error));
  cortar.push(onSnapshot(lista('reportes'), s => $('reps').replaceChildren(...s.docs.map(x => {
    const r = x.data(), c = el('div', '', 'card');
    c.append(el('b', `${r.mNombre} (ID ${r.mId}, ${r.mDiscord})`), el('p', `Reporta: ${r.pNombre} (ID ${r.pId}, ${r.pDiscord})`), el('p', r.texto), el('p', r.enlace));
    if (r.foto?.startsWith('data:image/jpeg')) { const i = el('img'); i.src = r.foto; i.alt = 'Prueba'; c.append(i); }
    c.append(boton('Borrar', () => deleteDoc(x.ref)));
    return c;
  })), error));
});
