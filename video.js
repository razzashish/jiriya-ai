(() => {
  const make = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids); return n;
  };
  document.head.append(make('style', { textContent: `
    #maker{max-width:600px;margin:40px auto;padding:20px;color:#fff;background:#141c41;border:1px solid #4b3f8f;border-radius:20px;scroll-margin-top:90px}
    #maker input,#maker select{display:block;width:100%;box-sizing:border-box;margin:6px 0 14px;padding:10px;border-radius:10px;font:inherit}
    #maker button,#maker a{display:inline-block;margin:6px 8px 6px 0;padding:10px 16px;border:0;border-radius:12px;background:linear-gradient(90deg,#7c3aed,#2563eb,#db2777);color:#fff;font:inherit;text-decoration:none}
    #maker video{width:100%;max-height:70vh;margin-top:12px}` }));

  const files = make('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true });
  const text = make('input', { type: 'text', maxLength: 80, placeholder: 'Video par likhne wala text' });
  const secs = make('select', {}, make('option', { value: 5, textContent: '5 seconds' }), make('option', { value: 10, textContent: '10 seconds' }));
  const go = make('button', { type: 'button', textContent: 'Video banayein' });
  const out = make('div');
  const wait = make('button', { type: 'button', textContent: 'AI video waitlist join karein' });
  const box = make('section', { id: 'maker' },
    make('h2', { textContent: 'Video Maker' }),
    make('p', { textContent: 'Apni photos se video banayein. Ye AI video nahi hai, aur photos aapke phone se bahar nahi jati.' }),
    make('label', {}, 'Photos (1 se 5)', files), make('label', {}, 'Text', text),
    make('label', {}, 'Duration', secs), go, out, wait);
  const gen = document.getElementById('generator');
  gen ? gen.after(box) : document.querySelector('footer').before(box);

  window.generate = () => notify('AI video generation jald aa raha hai. Abhi Video Maker use karein.');

  async function record() {
    const list = [...files.files];
    if (!list.length || list.length > 5) return notify('1 se 5 photos chunein.');
    if (list.some(f => f.size > 10e6)) return notify('Har photo 10 MB se chhoti honi chahiye.');
    const canvas = make('canvas', { width: 480, height: 854 });
    if (!window.MediaRecorder || !canvas.captureStream) return notify('Is browser me video nahi banegi. Chrome me kholein.');
    const imgs = await Promise.all(list.map(f => createImageBitmap(f)));
    const type = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const ctx = canvas.getContext('2d');
    const total = Number(secs.value) * 1000;

    const draw = t => {
      const each = total / imgs.length;
      const i = Math.min(Math.floor(t / each), imgs.length - 1);
      const img = imgs[i], part = (t - i * each) / each;
      const scale = Math.max(480 / img.width, 854 / img.height) * (1 + part * 0.08);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (480 - w) / 2, (854 - h) / 2, w, h);
      ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
      const lines = [''];
      text.value.trim().split(/\s+/).forEach(word => {
        const next = (lines.at(-1) + ' ' + word).trim();
        if (ctx.measureText(next).width > 440 && lines.at(-1)) lines.push(word);
        else lines[lines.length - 1] = next;
      });
      lines.forEach((line, n) => {
        const y = 780 - (lines.length - 1 - n) * 42;
        ctx.strokeText(line, 240, y, 440); ctx.fillText(line, 240, y, 440);
      });
    };

    draw(0);
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : {});
    const chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    const done = new Promise((ok, fail) => { rec.onstop = ok; rec.onerror = fail; });
    rec.start();
    const start = performance.now();
    const frame = now => {
      const t = Math.max(now - start, 0);
      draw(Math.min(t, total));
      if (t < total) requestAnimationFrame(frame); else rec.stop();
    };
    requestAnimationFrame(frame);
    await done;
    stream.getTracks().forEach(t => t.stop());

    const blob = new Blob(chunks, { type: rec.mimeType });
    const url = URL.createObjectURL(blob);
    const ext = rec.mimeType.includes('mp4') ? 'mp4' : 'webm';
    out.querySelector('video') && URL.revokeObjectURL(out.querySelector('video').src);
    out.replaceChildren(make('video', { src: url, controls: true, playsInline: true }),
      make('a', { href: url, download: 'jiriya-video.' + ext, textContent: 'Download' }));
  }

  go.onclick = async () => {
    go.disabled = true; go.textContent = 'Ban rahi hai… screen band na karein';
    try { await record(); } catch (e) { notify('Video nahi bani. Dusri photo try karein.'); }
    go.disabled = false; go.textContent = 'Video banayein';
  };

  wait.onclick = async () => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return notify('Pehle Google se login karein.');
    wait.disabled = true;
    const { error } = await supabaseClient.from('waitlist').insert({ user_id: session.user.id });
    wait.disabled = false;
    if (!error) notify('Aap waitlist me jud gaye.');
    else notify(error.code === '23505' ? 'Aap pehle se waitlist me hain.' : 'Jud nahi paya. Dobara try karein.');
  };
})();
