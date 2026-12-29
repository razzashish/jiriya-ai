(() => {
  const SITE = 'https://razzashish.github.io/jiriya-ai/';
  const db = supabaseClient;
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids); return n;
  };
  const params = new URLSearchParams(location.hash.slice(1) + '&' + location.search.slice(1));
  let busy = false, shownId = null;

  document.head.append(el('style', { textContent: `
    #account{max-width:900px;margin:40px auto;padding:0 16px;color:#fff;scroll-margin-top:90px}
    #account[hidden]{display:none}
    .jcard{background:rgba(20,28,65,.92);border:1px solid rgba(160,130,255,.3);border-radius:20px;
      padding:20px;margin:14px 0;backdrop-filter:blur(12px);overflow-wrap:anywhere;scroll-margin-top:90px}
    .jcard img{width:72px;height:72px;border-radius:50%}
    .jbtn{background:linear-gradient(90deg,#7c3aed,#2563eb,#db2777);color:#fff;border:0;
      border-radius:12px;padding:10px 16px;font:inherit;cursor:pointer}
    .jbtn:disabled{opacity:.6}` }));

  // Navigation
  const nav = document.getElementById('nav');
  const oldLogin = [...nav.querySelectorAll('a,button')].find(n => /login/i.test(n.textContent));
  if (oldLogin) oldLogin.remove();
  const loginBtn = el('button', { className: 'jbtn', type: 'button', textContent: 'Continue with Google' });
  const dashLink = el('a', { href: '#account', textContent: 'Dashboard' });
  const profLink = el('a', { href: '#profile', textContent: 'Profile' });
  const outBtn = el('button', { className: 'jbtn', type: 'button', textContent: 'Logout' });
  nav.append(loginBtn, dashLink, profLink, outBtn);
  [dashLink, profLink].forEach(a => a.onclick = () => nav.classList.remove('open'));

  // Dashboard
  const box = el('section', { id: 'account', hidden: true });
  document.querySelector('footer').before(box);

  const card = (title, ...lines) =>
    el('div', { className: 'jcard' }, el('h3', { textContent: title }),
      ...lines.map(t => el('p', { textContent: t })));
  const date = d => d ? new Date(d).toLocaleString('en-IN') : '-';

  function setNav(on) {
    loginBtn.style.display = on ? 'none' : '';
    [dashLink, profLink, outBtn].forEach(n => n.style.display = on ? '' : 'none');
  }

  async function login() {
    if (busy) return;
    busy = true; loginBtn.disabled = true;
    try {
      if (!navigator.onLine) throw new Error('offline');
      const { error } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: SITE } });
      if (error) throw error;
    } catch (e) {
      busy = false; loginBtn.disabled = false;
      notify('Login start nahi hua. Internet check karke dobara try karein.');
    }
  }
  loginBtn.onclick = login;
  addEventListener('pageshow', () => { busy = false; loginBtn.disabled = false; });

  outBtn.onclick = async () => {
    outBtn.disabled = true;
    const { error } = await db.auth.signOut({ scope: 'local' });
    outBtn.disabled = false;
    notify(error ? 'Logout nahi hua. Dobara try karein.' : 'Aap logout ho gaye.');
  };

  function loggedOut() {
    shownId = null; box.hidden = true; box.replaceChildren(); setNav(false);
  }

  async function loggedIn() {
    const { data: { user }, error } = await db.auth.getUser();
    if (error) {
      if (error.status === 401 || error.status === 403) {
        await db.auth.signOut({ scope: 'local' });
        notify('Session expire ho gaya. Dobara login karein.');
      } else { shownId = null; notify('Network problem. Page refresh karein.'); }
      return;
    }
    setNav(true); box.hidden = false;
    box.replaceChildren(card('Loading…'));

    const { data: p, error: dbError } = await db.rpc('sync_profile').single();
    if (dbError || !p) {
      shownId = null;
      const msg = dbError?.code === '42501' ? 'Database permission error.' : 'Profile load nahi hua.';
      box.replaceChildren(card(msg, 'SQL setup check karein aur page refresh karein.'));
      return;
    }

    const profile = card('Profile', 'Name: ' + (p.full_name || '-'), 'Email: ' + p.email,
      'Account created: ' + date(p.created_at), 'Last login: ' + date(p.last_login_at));
    profile.id = 'profile';
    if (p.avatar_url?.startsWith('https://'))
      profile.prepend(el('img', { src: p.avatar_url, alt: 'Profile picture', referrerPolicy: 'no-referrer' }));

    const { data: d, error: dashError } = await db.rpc('get_dashboard');
    let cards;
    if (dashError || !d) {
      cards = [card('Dashboard data load nahi hua', 'dashboard.sql check karein aur page refresh karein.')];
    } else {
      let left = Math.max(d.monthly_limit - d.used_month, 0);
      if (d.daily_limit !== null) left = Math.min(left, Math.max(d.daily_limit - d.used_today, 0));
      const videos = card('My Videos', ...(d.videos.length ? [] : ['Abhi koi video nahi hai.']));
      d.videos.forEach(v => {
        const row = el('p', { textContent: v.prompt + ' (' + v.status + ') ' });
        if (v.video_url?.startsWith('https://'))
          row.append(el('a', { href: v.video_url, textContent: 'Open', target: '_blank', rel: 'noopener' }));
        videos.append(row);
      });
      cards = [
        videos,
        card('My Subscription', d.plan.toUpperCase() + ' plan'),
        card('Video Credits', 'Abhi available: ' + left,
          'Use hue: ' + d.used_month + ' / ' + d.monthly_limit,
          'Video Maker: 8 sec free roz, lambi videos paid plan me.')
      ];
    }

    box.replaceChildren(
      el('h2', { textContent: 'Welcome, ' + (p.full_name || 'Creator') }),
      profile,
      ...cards,
      el('button', { className: 'jbtn', textContent: 'Logout', onclick: () => outBtn.click() })
    );
  }

  // Nayi pricing
  const plans = [
    ['Roz', '3 videos per day', 'Maximum 8 seconds', '480p quality'],
    ['30 din', '3 videos', 'Maximum 1 minute', '480p quality'],
    ['30 din', '5 videos', 'Maximum 1 minute', '480p quality'],
    ['30 din', '10 videos', 'Maximum 1 minute', '480p quality']
  ];
  ['₹0', '₹199', '₹299', '₹499'].forEach((price, i) => {
    const tag = document.querySelectorAll('#pricing .plan .price')[i];
    if (tag) tag.textContent = price;
  });
  document.querySelectorAll('#pricing .plan').forEach((plan, i) => {
    if (!plans[i]) return;
    const [period, ...items] = plans[i];
    plan.querySelector('.price + p').textContent = period;
    plan.querySelector('ul').replaceChildren(...items.map(t => el('li', { textContent: t })));
  });
  document.querySelectorAll('option').forEach(o => {
    if (/^\s*(15|30) Seconds/i.test(o.textContent)) o.remove();
  });

  setNav(false);
  db.auth.onAuthStateChange((event, session) => {
    // Supabase calls callback ke bahar chalani hain, warna app atak sakta hai
    setTimeout(() => {
      if (!session) return loggedOut();
      if (shownId === session.user.id) return;
      shownId = session.user.id;
      loggedIn().catch(() => { shownId = null; notify('Kuch galat hua. Page refresh karein.'); });
    }, 0);
  });

  if (params.get('error')) {
    notify(params.get('error') === 'access_denied'
      ? 'Google login cancel ho gaya.' : 'Google login fail hua. Dobara try karein.');
    history.replaceState(null, '', location.pathname);
  }

  const freeBtn = document.querySelector('#pricing .plan button');
  if (freeBtn) freeBtn.onclick = () => shownId ? location.hash = 'account' : login();
})();

document.body.append(Object.assign(document.createElement('script'), { src: 'video.js' }));
