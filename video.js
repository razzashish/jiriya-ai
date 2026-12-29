(() => {
  // Apni UPI ID aur WhatsApp number (91 ke saath) yahan likhein
  const UPI_ID = '';
  const WHATSAPP = '';
  const make = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids); return n;
  };
  document.head.append(make('style', { textContent: `
    #maker{max-width:600px;margin:40px auto;padding:20px;color:#fff;background:#141c41;border:1px solid #4b3f8f;border-radius:20px;scroll-margin-top:90px}
    #maker input,#maker select,#maker textarea{display:block;width:100%;box-sizing:border-box;margin:6px 0 14px;padding:10px;border-radius:10px;font:inherit}
    #maker button,#maker a{display:inline-block;margin:6px 8px 6px 0;padding:10px 16px;border:0;border-radius:12px;background:linear-gradient(90deg,#7c3aed,#2563eb,#db2777);color:#fff;font:inherit;text-decoration:none}
    #maker video{width:100%;max-height:70vh;margin-top:12px}` }));

  const files = make('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', multiple: true });
  const text = make('textarea', { maxLength: 1200, rows: 6, placeholder: 'Apni kahani ya text likhein. Har vaakya alag scene banega.' });
  const secs = make('select', {}, make('option', { value: 8, textContent: '8 seconds (free)' }), 
    make('option', { value: 30, textContent: '30 seconds (paid)' }), make('option', { value: 60, textContent: '1 minute (paid)' }));
  const mic = make('button', { type: 'button', textContent: '🎤 Awaaz record karein' });
  const audioFile = make('input', { type: 'file', accept: 'audio/*' });
  const heard = make('audio', { controls: true, hidden: true });
  let voice = null, micRec = null;
  const setVoice = blob => {
    voice = blob;
    if (heard.src) URL.revokeObjectURL(heard.src);
    heard.hidden = !blob;
    if (blob) heard.src = URL.createObjectURL(blob);
  };
  audioFile.onchange = () => setVoice(audioFile.files[0] || null);
  mic.onclick = async () => {
    if (micRec?.state === 'recording') return micRec.stop();
    mic.disabled = true;
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      const parts = [];
      micRec = new MediaRecorder(input);
      micRec.ondataavailable = e => parts.push(e.data);
      micRec.onstop = () => {
        input.getTracks().forEach(t => t.stop());
        setVoice(new Blob(parts, { type: micRec.mimeType }));
        mic.textContent = '🎤 Dobara record karein';
      };
      micRec.start();
      mic.textContent = '⏹ Recording rokein';
      const current = micRec;
      setTimeout(() => current.state === 'recording' && current.stop(), Number(secs.value) * 1000);
    } catch (e) { notify('Mic ki permission nahi mili.'); }
    mic.disabled = false;
  };
  const go = make('button', { type: 'button', textContent: 'Video banayein' });
  const out = make('div');
  const wait = make('button', { type: 'button', textContent: 'AI video waitlist join karein' });
  const box = make('section', { id: 'maker' },
    make('h2', { textContent: 'Video Maker' }),
    make('p', { textContent: 'Text ya photos se video banayein. Ye AI video nahi hai, aur aapka data phone se bahar nahi jata.' }),
    make('label', {}, 'Photos (zaroori nahi, max 5)', files), make('label', {}, 'Text', text),
    make('label', {}, 'Duration', secs), mic, heard,
    make('label', {}, 'Ya audio file chunein', audioFile), go, out, wait);
  const gen = document.getElementById('generator');
  gen ? gen.after(box) : document.querySelector('footer').before(box);

  window.generate = () => notify('AI video generation jald aa raha hai. Abhi Video Maker use karein.');

  async function record() {
    const list = [...files.files];
    if (list.length > 5) return notify('Zyada se zyada 5 photos chunein.');
    if (!list.length && !text.value.trim()) return notify('Text likhein ya photo chunein.');
    if (list.some(f => f.size > 10e6)) return notify('Har photo 10 MB se chhoti honi chahiye.');
    const canvas = make('canvas', { width: 480, height: 854 });
    if (!window.MediaRecorder || !canvas.captureStream) return notify('Is browser me video nahi banegi. Chrome me kholein.');
    const credit = async commit => {
      const { data, error } = await supabaseClient.rpc('use_credit', { p_seconds: Number(secs.value), p_commit: commit });
      if (error) notify('Pehle login karein, ya thodi der baad try karein.');
      else if (!data) notify(secs.value === '8' ? 'Aaj ki 3 free videos ho gayi.' : 'Iske liye paid plan chahiye.');
      return !error && data;
    };
    if (!await credit(false)) return;
    const imgs = await Promise.all(list.map(f => createImageBitmap(f)));
    const type = ['video/mp4', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const ctx = canvas.getContext('2d');
    const total = Number(secs.value) * 1000;

    const photo = (i, part, alpha) => {
      const img = imgs[i];
      const zoom = i % 2 ? 1.3 - part * 0.25 : 1.05 + part * 0.25;
      const scale = Math.max(480 / img.width, 854 / img.height) * zoom;
      const w = img.width * scale, h = img.height * scale;
      const pan = (i % 2 ? 0.5 - part : part - 0.5) * (w - 480) * 0.9;
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, (480 - w) / 2 + pan, (854 - h) / 2, w, h);
      ctx.globalAlpha = 1;
    };

    // Text ko scenes me todna
    const scenes = [];
    (text.value.match(/[^.!?।\n]+[.!?।]*/g) || []).forEach(sentence => {
      let part = '';
      sentence.trim().split(/\s+/).forEach(word => {
        if ((part + ' ' + word).length > 90 && part) { scenes.push(part); part = word; }
        else part = (part + ' ' + word).trim();
      });
      if (part) scenes.push(part);
    });

    const background = t => {
      const step = total / Math.max(scenes.length, 1);
      const hue = 220 + Math.floor(t / step) * 47;
      const g = ctx.createLinearGradient(0, 0, 480, 854);
      g.addColorStop(0, `hsl(${hue},70%,12%)`);
      g.addColorStop(1, `hsl(${hue + 70},75%,35%)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 480, 854);
      for (let k = 0; k < 14; k++) {
        ctx.beginPath();
        ctx.arc((k * 137 + Math.sin(t / 1500 + k) * 60) % 480,
          854 - ((k * 211 + t * (0.03 + k * 0.004)) % 900), 8 + (k % 5) * 9, 0, 7);
        ctx.fillStyle = `hsla(${hue + k * 12},90%,70%,0.25)`;
        ctx.fill();
      }
    };

    const draw = t => {
      const each = total / imgs.length;
      const i = Math.min(Math.floor(t / each), imgs.length - 1);
      const local = t - i * each;
      if (!imgs.length) background(t);
      else if (i > 0 && local < 600) {
        photo(i - 1, 1, 1);
        photo(i, local / each, local / 600);
      } else photo(i, local / each, 1);
      ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
      const lines = [''];
      const step = total / Math.max(scenes.length, 1);
      const s = Math.min(Math.floor(t / step), scenes.length - 1);
      (scenes[s] || '').split(' ').forEach(word => {
        const next = (lines.at(-1) + ' ' + word).trim();
        if (ctx.measureText(next).width > 440 && lines.at(-1)) lines.push(word);
        else lines[lines.length - 1] = next;
      });
      lines.forEach((line, n) => {
        const base = imgs.length ? 780 : 427 + (lines.length - 1) * 21;
        const y = base - (lines.length - 1 - n) * 42 + Math.max(0, 1 - (t - Math.max(s, 0) * step) / 600) * 80;
        ctx.strokeText(line, 240, y, 440); ctx.fillText(line, 240, y, 440);
      });
    };

    draw(0);
    const stream = canvas.captureStream(30);
    let audio, source;
    if (voice) {
      audio = new AudioContext();
      await audio.resume();
      source = audio.createBufferSource();
      source.buffer = await audio.decodeAudioData(await voice.arrayBuffer());
      const dest = audio.createMediaStreamDestination();
      source.connect(dest);
      stream.addTrack(dest.stream.getAudioTracks()[0]);
    }
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : {});
    const chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    const done = new Promise((ok, fail) => { rec.onstop = ok; rec.onerror = fail; });
    rec.start();
    source?.start();
    const start = performance.now();
    const frame = now => {
      const t = Math.max(now - start, 0);
      draw(Math.min(t, total));
      if (t < total) requestAnimationFrame(frame); else rec.stop();
    };
    requestAnimationFrame(frame);
    await done;
    await audio?.close();
    stream.getTracks().forEach(t => t.stop());

    if (!await credit(true)) return;
    const blob = new Blob(chunks, { type: rec.mimeType });
    const url = URL.createObjectURL(blob);
    const ext = rec.mimeType.includes('mp4') ? 'mp4' : 'webm';
    out.querySelector('video') && URL.revokeObjectURL(out.querySelector('video').src);
    out.replaceChildren(make('video', { src: url, controls: true, playsInline: true }),
      make('a', { href: url, download: 'jiriya-video.' + ext, textContent: 'Download' }));
  }

  go.onclick = async () => {
    go.disabled = true; go.textContent = 'Ban rahi hai… screen band na karein';
    try { await record(); } catch (e) { notify('Video nahi bani. Dusri photo ya audio try karein.'); }
    go.disabled = false; go.textContent = 'Video banayein';
  };

  [['starter', 199], ['creator', 299], ['pro', 499]].forEach(([plan, price], i) => {
    const button = document.querySelectorAll('#pricing .plan button')[i + 1];
    if (!button) return;
    button.textContent = 'UPI se ₹' + price + ' pay karein';
    button.onclick = async () => {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) return notify('Pehle Google se login karein.');
      if (!UPI_ID || !WHATSAPP) return notify('Payment jald shuru hoga.');
      const message = `JIRIYA AI ${plan} plan, ₹${price}, email: ${session.user.email}. Payment screenshot bhej raha hoon.`;
      out.replaceChildren(
        make('p', { textContent: `1. ₹${price} UPI par bhejein: ${UPI_ID}. 2. WhatsApp par screenshot bhejein. Verify hone ke baad plan chalu hoga.` }),
        make('a', { href: `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=JIRIYA%20AI&am=${price}&cu=INR`, textContent: 'UPI app kholein' }),
        make('a', { href: `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`, textContent: 'WhatsApp par bhejein' }));
      box.scrollIntoView();
    };
  });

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
