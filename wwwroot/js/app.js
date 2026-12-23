const $ = id => document.getElementById(id);
const PERMS = [[1, 'المحادثات والرد'], [2, 'تعديل الـ prompt'], [4, 'النشر'], [8, 'إضافة وتعديل الصفحات'], [16, 'إعدادات الـ AI']];
let data, tab = 'chats', timer;

async function api(path, body) {
  const r = await fetch('/api/panel' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Panel': '1' }, body: JSON.stringify(body) });
  if (r.status === 401) { login(); throw new Error(path === '/login' ? 'بيانات الدخول غلط' : 'سجّل الدخول'); }
  if (r.status === 403) throw new Error('مالكش صلاحية للعملية دى');
  if (r.status === 429) throw new Error('محاولات كتير، استنى شوية');
  if (!r.ok) throw new Error(await r.text() || 'خطأ ' + r.status);
  const t = await r.text(); return t && JSON.parse(t);
}
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e;
}
function toast(text, bad) {
  $('toast').textContent = text; $('toast').className = bad ? 'bad' : '';
  clearTimeout(timer); timer = setTimeout(() => $('toast').textContent = '', 4000);
}
function btn(text, fn, cls = '') {
  return el('button', { type: 'button', textContent: text, className: cls, onclick: async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await fn(); } catch (x) { toast(x.message, true); } finally { b.disabled = false; }
  } });
}
const can = p => (data.me.permissions & p) !== 0;
const add = (...x) => $('view').append(...x);
const panel = (title, open, ...kids) =>
  el('details', { className: 'panel', open }, el('summary', { textContent: title }), el('div', { className: 'body' }, ...kids));
const check = (text, checked) => {
  const input = el('input', { type: 'checkbox', checked });
  return [el('label', { className: 'check' }, input, text), input];
};
// حقل بعنوان
function field(label, value = '', type = 'text', options) {
  let i;
  if (type === 'select') i = el('select', {}, ...options.map(([v, t]) => el('option', { value: v, textContent: t })));
  else if (type === 'area') i = el('textarea', { rows: 5 });
  else i = el('input', { type, autocomplete: type === 'password' ? 'new-password' : 'off' });
  i.value = value ?? '';
  return [el('label', {}, label, i), i];
}
const remove = (path, question) => btn('حذف', async () => {
  if (!confirm(question)) return;
  await api(path, {}); toast('تم الحذف'); await show(tab);
}, 'danger');
const save = (path, body) => btn('حفظ', async () => { await api(path, body()); toast('تم الحفظ'); await show(tab); }, 'primary');

function login() {
  $('nav').hidden = true;
  const [uBox, u] = field('اسم المستخدم'), [pBox, p] = field('كلمة السر', '', 'password');
  const go = btn('دخول', async () => { await api('/login', { username: u.value, password: p.value }); await show('chats'); }, 'primary');
  p.onkeydown = e => { if (e.key === 'Enter') go.click(); };
  $('view').replaceChildren(el('div', { className: 'login' }, el('h1', { textContent: 'SocialBot' }),
    el('div', { className: 'panel' }, el('div', { className: 'body' }, uBox, pBox, go))));
}

async function show(next) {
  data = await api('/data');
  const tabs = [['chats', 'المحادثات', can(1)], ['pages', 'الصفحات', can(2 | 4 | 8)],
    ['users', 'المستخدمين', data.me.isAdmin], ['providers', 'الذكاء الاصطناعى', can(16)]].filter(t => t[2]);
  tab = tabs.some(t => t[0] === next) ? next : tabs[0]?.[0];
  $('nav').hidden = false;
  $('nav').replaceChildren(el('strong', { textContent: 'SocialBot' }),
    ...tabs.map(([k, t]) => btn(t, () => show(k), k === tab ? 'on' : '')),
    btn('خروج ' + data.me.username, async () => { await api('/logout', {}); login(); }, 'out'));
  $('view').replaceChildren(el('h1', { textContent: tabs.find(t => t[0] === tab)?.[1] || 'مفيش صلاحيات للحساب ده' }));
  if (tab) await views[tab]();
}

const views = {
  async chats() {
    const list = await api('/chats');
    if (!list.length) add(el('p', { textContent: 'لسه مفيش محادثات.' }));
    for (const c of list) add(el('div', { className: 'panel chat' + (c.needsHuman ? ' wait' : '') },
      el('span', { textContent: `${c.page} (${c.channel}) ${c.targetId}${c.needsHuman ? ' - مستنى موظف' : ''}` }),
      btn('فتح', () => openChat(c.id))));
  },
  pages() {
    const ais = [['', 'بدون (تحويل لموظف)'], ...data.providers.map(p => [p.id, p.name])];
    if (can(8)) pageForm({ active: true }, ais, true);
    for (const p of data.pages) pageForm(p, ais, false);
  },
  users() {
    for (const u of [{ active: true, permissions: 7, pageIds: [] }, ...data.users]) {
      const [nBox, name] = field('اسم المستخدم', u.username);
      const [pBox, pass] = field(u.id ? 'كلمة سر جديدة (اختيارى)' : 'كلمة السر', '', 'password');
      const [aBox, admin] = check('أدمن (كل الصلاحيات)', u.isAdmin), [onBox, active] = check('الحساب مفعّل', u.active);
      const perms = PERMS.map(([bit, text]) => [bit, ...check(text, (u.permissions & bit) !== 0)]);
      const pages = data.pages.map(p => [p.id, ...check(p.name || p.id, u.pageIds.includes(p.id))]);
      add(panel(u.id ? u.username : 'مستخدم جديد', false, nBox, pBox, aBox, onBox,
        el('fieldset', {}, el('legend', { textContent: 'يقدر يعمل إيه' }), ...perms.map(x => x[1])),
        el('fieldset', {}, el('legend', { textContent: 'يدخل على أنهى صفحات' }), ...pages.map(x => x[1])),
        el('div', { className: 'actions' },
          save('/users', () => ({ id: u.id || 0, username: name.value, password: pass.value, isAdmin: admin.checked,
            active: active.checked, permissions: perms.reduce((s, x) => s + (x[2].checked ? x[0] : 0), 0),
            pageIds: pages.filter(x => x[2].checked).map(x => x[0]) })),
          ...(u.id ? [remove(`/users/${u.id}/delete`, `حذف المستخدم ${u.username}؟`)] : []))));
    }
  },
  providers() {
    add(el('p', { textContent: 'أمثلة للموديل: claude-haiku-5-5 أو gpt-6-luna أو gemini-3.5-flash-lite' }));
    for (const p of [{ type: 0 }, ...data.providers]) {
      const [tBox, type] = field('النوع', p.type, 'select', [[0, 'Claude'], [1, 'OpenAI'], [2, 'Gemini']]);
      const [nBox, name] = field('الاسم', p.name), [mBox, model] = field('الموديل', p.model);
      const [kBox, key] = field(p.hasKey ? 'API Key (فاضى = زى ما هو)' : 'API Key', '', 'password');
      add(panel(p.id ? p.name : 'AI جديد', false, tBox, nBox, mBox, kBox, el('div', { className: 'actions' },
        save('/providers', () => ({ id: p.id || 0, type: +type.value, name: name.value, model: model.value, apiKey: key.value })),
        ...(p.id ? [btn('اختبار المحفوظ', async () => toast((await api(`/providers/${p.id}/test`, {})).text)),
          remove(`/providers/${p.id}/delete`, `حذف ${p.name}؟`)] : []))));
    }
  }
};

function pageForm(p, ais, isNew) {
  const kids = [], actions = el('div', { className: 'actions' }), path = `/pages/${encodeURIComponent(p.id)}`;
  const [prBox, prompt] = field('Prompt (تعليمات البوت)', p.prompt, 'area');
  if (can(8)) {
    const [iBox, id] = field('Page ID أو PhoneNumberId', p.id); id.disabled = !isNew;
    const [nBox, name] = field('اسم الصفحة', p.name);
    const [tBox, token] = field(p.hasToken ? 'Token (فاضى = زى ما هو)' : 'Token', '', 'password');
    const [aiBox, ai] = field('الذكاء الاصطناعى', p.providerId, 'select', ais);
    const [wBox, wa] = check('رقم واتساب', p.isWhatsApp), [onBox, active] = check('البوت شغال', p.active);
    kids.push(iBox, nBox, tBox, aiBox, wBox, onBox, prBox);
    actions.append(save('/pages', () => ({ id: id.value, name: name.value, token: token.value, prompt: prompt.value,
      isWhatsApp: wa.checked, active: active.checked, providerId: +ai.value || null, isNew })));
    if (!isNew) {
      if (!p.isWhatsApp) actions.append(btn('اشتراك Webhook', async () => { await api(path + '/subscribe', {}); toast('تم الاشتراك'); }));
      actions.append(remove(path + '/delete', `حذف ${p.name}؟ هتتمسح كل محادثاتها كمان.`));
    }
  } else if (can(2)) {
    kids.push(prBox);
    actions.append(save(path + '/prompt', () => ({ value: prompt.value })));
  }
  kids.push(actions);
  if (!isNew && !p.isWhatsApp && can(4)) {
    const [poBox, post] = field('منشور (اكتب النص أو الموضوع)', '', 'area');
    const [whBox, when] = field('جدولة (اختيارى)', '', 'datetime-local');
    kids.push(poBox, whBox, el('div', { className: 'actions' },
      btn('اكتب بالـ AI', async () => { post.value = (await api(path + '/generate', { value: post.value })).text || ''; }),
      btn('نشر', async () => {
        if (!confirm(when.value ? 'جدولة المنشور؟' : 'نشر على الصفحة الآن؟')) return;
        await api(path + '/publish', { value: post.value, scheduleAt: when.value ? new Date(when.value).toISOString() : null });
        post.value = ''; when.value = ''; toast('تم');
      })));
  }
  add(panel(isNew ? 'إضافة صفحة' : p.name || p.id, false, ...kids));
}

async function openChat(id) {
  const msgs = await api('/chats/' + id);
  const text = el('textarea', { rows: 3, placeholder: 'اكتب الرد' });
  const reload = async () => { const draft = text.value; await openChat(id); $('view').querySelector('textarea').value = draft; };
  $('view').replaceChildren(el('h1', { textContent: 'المحادثة' }),
    el('div', { className: 'thread' }, ...msgs.map(m => el('div', { className: 'm ' + m.sender, textContent: m.text }))),
    text, el('div', { className: 'actions' },
      btn('إرسال', async () => { await api(`/chats/${id}/reply`, { value: text.value }); await openChat(id); }, 'primary'),
      btn('تحديث', reload),
      btn('رجّع للبوت', async () => { await api(`/chats/${id}/bot`, {}); await show('chats'); })));
}

show('chats').catch(() => {});
