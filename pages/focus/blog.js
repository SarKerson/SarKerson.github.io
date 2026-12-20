const oldKey = 'eric-focus-v1';
const tasksKey = 'stilltime.blog.today.v1';
const today = () => new Date().toLocaleDateString('en-CA');
const names = ['focus', 'short', 'long'];
const minutes = [25, 5, 15];
export const readLatest = key => { try { return localStorage.getItem(key); } catch { return null; } };
const parse = raw => { try { return JSON.parse(raw); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
const validUrl = value => {
  try { const u = new URL(value); if (typeof value === 'string' && u.protocol === 'https:' && !u.username && !u.password) return u.href; } catch {}
  return '';
};
const cleanTasks = items => (Array.isArray(items) ? items : []).filter(x=>typeof x?.name==='string'&&x.name.trim()).slice(0,20).map(x=>({name:x.name.trim().slice(0,100),done:x.done===true}));
export function migrateLegacy(timerKey) {
  const old = parse(readLatest(oldKey)) || {};
  const source = old.timer;
  if (!readLatest(timerKey) && source && Number.isInteger(source.mode) && source.mode >= 0 && source.mode < names.length) {
    const mode = source.mode, deadline = Number.isSafeInteger(source.end) && source.end > 0 ? source.end : null;
    const max = minutes[mode] * 60;
    const remaining = Number.isFinite(source.left) && source.left > 0 ? Math.min(max, source.left / 1000) : max;
    const completed = Number.isSafeInteger(old.count) && old.count >= 0 ? old.count : 0;
    save(timerKey, {phase:names[mode],status:deadline ? 'running' : remaining < max ? 'paused' : 'ready',remaining,deadline,completed,settings:{focus:25,short:5,long:15,sound:true}});
  }
  if (!readLatest(tasksKey) && old.slotDay === today()) save(tasksKey, {day:today(),items:cleanTasks(old.tasks)});
  return {audio:validUrl(old.prefs?.audio),volume:typeof old.prefs?.volume === 'number' && old.prefs.volume >= 0 && old.prefs.volume <= 1 ? old.prefs.volume : .35};
}
export function setupBlog(legacy) {
  const by = id => document.getElementById(id);
  const panel = by('today-panel'), list = by('today-items'), input = by('today-input');
  let items = [];
  function sync() { const data = parse(readLatest(tasksKey)); items = data?.day === today() ? cleanTasks(data.items) : []; }
  function push() { save(tasksKey, {day:today(),items}); draw(); }
  function draw() {
    list.replaceChildren(...items.map((item,i)=>{
      const li=document.createElement('li'),label=document.createElement('label'),check=document.createElement('input'),remove=document.createElement('button');
      check.type='checkbox'; check.checked=item.done;
      check.onchange=()=>{sync(); if (items[i]?.name===item.name) items[i].done=check.checked; push();};
      label.append(check,document.createTextNode(item.name));
      remove.textContent='×'; remove.type='button'; remove.setAttribute('aria-label','删除 '+item.name);
      remove.onclick=()=>{sync(); if (items[i]?.name===item.name) items.splice(i,1); push();};
      li.append(label,remove); return li;
    }));
  }
  by('today-button').onclick=()=>{sync(); draw(); panel.showModal();};
  by('today-close').onclick=()=>panel.close();
  by('today-form').onsubmit=e=>{e.preventDefault();sync(); if (input.value.trim() && items.length<20) {items.push({name:input.value.trim().slice(0,100),done:false});input.value='';push();}};
  window.addEventListener('storage',e=>{if(e.key===tasksKey&&panel.open){sync();draw();}});
  const jazz=by('jazz'), oldMusic=by('legacy-music'), volume=by('jazz-volume'), userAudio=by('audio'), player=new Audio();
  player.preload='none'; player.loop=true; player.volume=legacy.volume; volume.value=legacy.volume;
  const savedVolume=readLatest('stilltime.blog.volume');
  if(savedVolume!==null && Number(savedVolume)>=0 && Number(savedVolume)<=1) player.volume=volume.value=Number(savedVolume);
  volume.oninput=()=>{player.volume=+volume.value;save('stilltime.blog.volume',player.volume);};
  let active=null;
  oldMusic.hidden=!legacy.audio;
  const label=()=>{
    const playing=active===jazz&&!player.paused;
    jazz.textContent=playing?'暂停':'播放';
    jazz.setAttribute('aria-label',playing?'暂停背景音乐':'播放《Cool Vibes》');
    oldMusic.textContent=active===oldMusic&&!player.paused?'暂停原来的背景音乐':'播放原来的背景音乐';
  };
  for(const event of ['play','pause','ended']) player.addEventListener(event,label);
  userAudio.addEventListener('play',()=>player.pause());
  function select(button,src){
    button.onclick=async()=>{
      const err=by('music-error');
      err.textContent='';
      if(active===button&&!player.paused){player.pause();return;}
      try{
        userAudio.pause();
        if(active!==button){player.pause();player.src=src;active=button;label();}
        await player.play();
      }catch(error){
        if(active===button&&error.name!=='AbortError'){
          err.textContent='无法播放这段音乐，计时不受影响。';
          label();
        }
      }
    };
  }
  select(jazz,'./cool-vibes.mp3');
  if(legacy.audio)select(oldMusic,legacy.audio);
  label();
  return {tasksOpen:()=>panel.open};
}
