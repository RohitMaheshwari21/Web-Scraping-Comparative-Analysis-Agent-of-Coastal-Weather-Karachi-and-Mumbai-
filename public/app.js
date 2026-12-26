import { areas } from './areas.js';
const form = document.querySelector('#filters');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const canvas = document.querySelector('#chart');
const explain = document.querySelector('#explain');
const answer = document.querySelector('#answer');
const showGap = document.querySelector('#show-gap');
let comparison;
let activeRequest;

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
form.elements.date.value = today;
const formatValue = value => Number.isFinite(value) ? value : '—';

function draw() {
  if (!comparison || results.hidden || !canvas.clientWidth) return;
  const { rows, metric } = comparison;
  const difference = showGap.checked;
  const unit = difference && metric.unit === '%' ? 'percentage points' : metric.unit;
  document.querySelector('#chart-title').textContent = difference
    ? names()[1]+' minus '+names()[0]+' (' + unit + ')' : metric.label + ' (' + unit + ')';
  document.querySelector('#legend').hidden = difference;
  const series = difference ? [['gap', '#176055']]
    : [['coastal', '#176055'], ['inland', '#ad4e27']];
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.font = '12px system-ui';
  const values = rows.flatMap(row => series.map(([key]) => row[key])).filter(Number.isFinite);
  if (!values.length) return;
  if (difference) values.push(0);
  const min = Math.floor(Math.min(...values)) - 1;
  const max = Math.ceil(Math.max(...values)) + 1;
  const x = index => 35 + index / Math.max(1, rows.length - 1) * (width - 55);
  const y = value => 12 + (max - value) / (max - min) * (height - 40);
  context.fillStyle = '#44645d';
  for (let tick = 0; tick <= 4; tick++) {
    const value = min + (max - min) * tick / 4;
    context.fillText(value.toFixed(1), 0, y(value) + 4);
    context.fillStyle = '#dce7df';
    context.fillRect(35, y(value), width - 40, 1);
    context.fillStyle = '#44645d';
  }
  rows.forEach((row, index) => {
    if (index % 6 === 0) context.fillText(row.time.slice(11, 16), x(index), height - 5);
  });
  for (const [key, color] of series) {
    context.beginPath();
    context.strokeStyle = color;
    context.lineWidth = 2.5;
    let connected = false;
    rows.forEach((row, index) => {
      if (!Number.isFinite(row[key])) {
        connected = false;
        return;
      }
      const coordinates = [x(index), y(row[key])];
      if (connected) context.lineTo(...coordinates);
      else context.moveTo(...coordinates);
      connected = true;
    });
    context.stroke();
  }
}

async function compare(event) {
  event?.preventDefault();
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  comparison = undefined;
  results.hidden = true;
  answer.textContent = '';
  status.textContent = 'Loading hourly weather…';
  const params = new URLSearchParams(new FormData(form));
  params.set('from',place.value);
  params.set('to',other.value);
  try {
    const response = await fetch('/api/comparison?' + params, { signal: request.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    comparison = { ...data, params };
    status.textContent = data.date + ' · ' + data.stats.matched + ' matched hours';
    document.querySelector('#evidence').textContent = data.evidence;
    document.querySelector('#hours').replaceChildren(...data.rows.map(row => {
      const tr = document.createElement('tr');
      for (const value of [row.time.slice(11, 16), ...[row.coastal, row.inland, row.gap].map(formatValue)]) {
        const cell = tr.insertCell();
        cell.textContent = value;
      }
      return tr;
    }));
    results.hidden = false;
    draw();
  } catch (error) {
    if (error.name !== 'AbortError') status.textContent = error.message;
  }
}

explain.addEventListener('click', async () => {
  const current = comparison;
  if (!current) return;
  explain.disabled = true;
  answer.textContent = 'Preparing an explanation…';
  try {
    const params = new URLSearchParams(current.params);
    params.set('explain', '1');
    const response = await fetch('/api/comparison?' + params);
    const data = await response.json();
    if (comparison === current) {
      answer.textContent = response.ok && data.evidence === current.evidence
        ? data.answer.provider + ' · ' + data.answer.text
        : 'Built-in analysis · ' + current.evidence;
    }
  } catch {
    if (comparison === current) answer.textContent = 'Built-in analysis · ' + current.evidence;
  } finally {
    explain.disabled = false;
  }
});

form.addEventListener('submit', compare);
window.addEventListener('resize', draw);
showGap.addEventListener('change', draw);
const byId = id => document.getElementById(id);
const place = byId('place');
const measure = byId('measure');
let forecast;
let selected = 0;
let fahrenheit = localStorage.units === 'F';
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let requestId = 0;
const temp = value => Math.round(fahrenheit ? value * 1.8 + 32 : value) + '°';
const time = iso => iso.slice(11,16);
const dayName = date => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'});
const localNow = () => new Date(Date.now() + 18000000).toISOString();

function weather(code, day = true) {
  if(code >= 95) return ['⛈️','Thunderstorms'];
  if(code >= 80) return ['🌦️','Showers'];
  if(code >= 71) return ['🌨️','Snow'];
  if(code >= 51) return ['🌧️','Rain'];
  if(code >= 45) return ['🌫️','Fog'];
  if(code === 3) return ['☁️','Overcast'];
  if(code > 0) return [day ? '🌤️' : '☁️','Partly cloudy'];
  return day ? ['☀️','Clear skies'] : ['🌙','Clear night'];
}

function renderForecast() {
  byId('units').textContent = fahrenheit ? 'Use °C' : 'Use °F';
  if(!forecast) return;
  const {current:c, hourly:h, daily:d} = forecast;
  renderPlan();
  renderGame();
  renderMemory();
  byId('degrees').textContent = temp(c.temperature_2m);
  byId('condition').textContent = weather(c.weather_code,c.is_day)[1];
  byId('range').textContent = 'Feels like ' + temp(c.apparent_temperature) + '   ·   High ' +
    temp(d.temperature_2m_max[0]) + '   Low ' + temp(d.temperature_2m_min[0]);
  const metrics = [['Humidity',c.relative_humidity_2m+'%'],['Wind',c.wind_speed_10m+' km/h'],
    ['Rain chance today',d.precipitation_probability_max[0]+'%'],['Peak UV today',d.uv_index_max[0]]];
  byId('metrics').innerHTML = metrics.map(([name,value]) =>
    '<article>'+name+'<b>'+value+'</b></article>').join('');
  byId('days').replaceChildren(...d.time.map((date,index)=>{
    const button = document.createElement('button');
    button.classList.toggle('active',index===selected);
    button.setAttribute('aria-pressed',index===selected);
    button.innerHTML = (index ? dayName(date) : 'Today')+'<span>'+weather(d.weather_code[index])[0]+
      '</span><small>'+d.precipitation_probability_max[index]+'%</small><b>'+
      temp(d.temperature_2m_min[index])+' / '+temp(d.temperature_2m_max[index])+'</b>';
    button.onclick = () => {selected=index; renderForecast(); if(innerWidth<=760) byId('forecast').scrollIntoView();};
    return button;
  }));
  const first = selected ? selected*24 : Number(c.time.slice(11,13));
  const cards = h.time.slice(first,first+24).map((stamp,offset)=>{
    const index = first+offset;
    const value = [temp(h.temperature_2m[index]),h.precipitation_probability[index]+'%',
      h.wind_speed_10m[index]+' km/h'][measure.selectedIndex];
    const label = !selected && !offset ? 'Now' : time(stamp);
    return '<div class="hour">'+label+'<span>'+weather(h.weather_code[index],h.is_day[index])[0]+
      '</span><b>'+value+'</b></div>';
  });
  byId('hourly').innerHTML = cards.join('');
  byId('hourly').scrollLeft = 0;
  byId('hourly').previousElementSibling.querySelector('h2').textContent =
    selected ? dayName(d.time[selected])+' hourly' : 'Next 24 hours';
  const rise = d.sunrise[selected], set = d.sunset[selected];
  const minutes = Math.round((Date.parse(set+'Z')-Date.parse(rise+'Z'))/60000);
  const elapsed = (Date.parse(c.time+'Z')-Date.parse(rise+'Z'))/60000;
  byId('sun').innerHTML = '↑ Sunrise '+time(rise)+'　 ↓ Sunset '+time(set)+
    '<p>'+Math.floor(minutes/60)+'h '+minutes%60+'m of daylight</p>'+
    (selected ? '' : '<progress aria-label="Daylight elapsed" max="'+minutes+'" value="'+Math.max(0,elapsed)+'"></progress>');
  showHour();
}

async function refresh() {
  const id = ++requestId;
  const [latitude,longitude] = areas[place.value].slice(1,3);
  const params = new URLSearchParams({latitude,longitude,past_days:14,timezone:'Asia/Karachi',
    current:'temperature_2m,apparent_temperature,weather_code,is_day,cloud_cover,wind_speed_10m,relative_humidity_2m',
    hourly:'cloud_cover,apparent_temperature,precipitation,temperature_2m,weather_code,is_day,precipitation_probability,wind_speed_10m',
    daily:'temperature_2m_min,temperature_2m_max,weather_code,precipitation_probability_max,uv_index_max,sunrise,sunset'});
  byId('fresh').textContent='Updating…';
  const key = 'weather-v4-'+latitude+'-'+longitude;
  try {
    const response = await fetch('https://api.open-meteo.com/v1/forecast?'+params,{signal:AbortSignal.timeout(12000)});
    if(!response.ok) throw Error();
    const data = await response.json();
    if(id!==requestId) return;
    data.history={};
    for(const [key,values] of Object.entries(data.daily)){
      data.history[key]=values.slice(0,14);
      data.daily[key]=values.slice(14);
    }
    for(const [key,values] of Object.entries(data.hourly)) data.hourly[key]=values.slice(14*24);
    forecast=data;
    byId('fresh').textContent='Updated '+time(data.current.time)+' PKT · Refreshes every 15 min';
    try {localStorage.setItem(key,JSON.stringify(data));} catch {}
  } catch {
    if(id!==requestId) return;
    forecast=JSON.parse(localStorage.getItem(key)||'null');
    byId('fresh').textContent=forecast ? 'Saved forecast · '+forecast.current.time.replace('T',' ') : 'Weather unavailable. Try Refresh.';
    if(!forecast) byId('condition').textContent='Forecast unavailable';
  }
  renderForecast();
}

const sky = byId('sky');
const ctx = sky.getContext('2d');
function paint(ms) {
  const w=sky.clientWidth, h=sky.clientHeight;
  const scale=Math.min(devicePixelRatio,2);
  if(sky.width!==Math.round(w*scale)||sky.height!==Math.round(h*scale)){
    sky.width=Math.round(w*scale);
    sky.height=Math.round(h*scale);
  }
  ctx.setTransform(scale,0,0,scale,0,0);
  const c=previewConditions() || forecast?.current;
  const night=c ? !c.is_day : false;
  const rain=c?.weather_code>=51;
  const t=paused ? 0 : ms/1000;
  const horizon=h*.73;
  function gradient(y,end,colors){
    const fill=ctx.createLinearGradient(0,y,0,end);
    colors.forEach((color,index)=>fill.addColorStop(index/(colors.length-1),color));
    ctx.fillStyle=fill;
    ctx.fillRect(0,y,w,end-y);
  }
  function circle(x,y,r,color){
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fill();
  }
  gradient(0,horizon,night?['#091636','#304b84','#e1928b']:rain?
    ['#354969','#93aabe','#c7d6d9']:['#1565b0','#70bcef','#ffdea8']);
  if(night) for(let i=1;i<105;i++) circle(i*173%w,i*79%(h*.54),i%3*.55,'#ffffff99');
  const x=w*.76,y=h*.32;
  ctx.shadowBlur=46;
  ctx.shadowColor='#ffe698';
  circle(x,y,h*.105,night?'#fff9df':'#fff1b4');
  ctx.shadowBlur=0;
  for(let i=0;i<3+(c?.cloud_cover||0)/9;i++){
    const cx=(i*217+t*(3+i%4))%(w+220)-110;
    const cy=h*(.15+(i*17%42)/100);
    ctx.fillStyle=night?'#7783ae55':'#ffffff60';
    ctx.beginPath();
    ctx.ellipse(cx,cy,88,9,0,0,7);
    ctx.ellipse(cx+12,cy-6,42,14,0,0,7);
    ctx.fill();
  }
  for(let i=0;i<100;i++){
    const height=8+(i*29%41)*(i%6===0?1.8:1);
    ctx.fillStyle=night?'#172845':'#437498';
    ctx.fillRect(w*.89+i*8,horizon-height,9,height);
  }
  gradient(horizon,h,night?['#283e66','#091e38']:['#3196b6','#075582']);
  for(let i=0;i<280;i++){
    const depth=(i*73%281)/281;
    const left=(i*83+t*9*depth)%w;
    ctx.fillStyle=Math.abs(left-x)<depth*76+12?'#ffdf9b99':'#bcecff44';
    ctx.fillRect(left,horizon+depth*h*.27+Math.sin(t*1.7+i)*2,4+depth*23,1.4);
  }
  for(const [position,size] of [[.61,.14],[.88,.085]]){
    const bx=w*position,by=h*.81+Math.sin(t+position)*2,s=h*size;
    ctx.fillStyle='#102c49';
    ctx.beginPath();
    ctx.moveTo(bx-s*.48,by);ctx.lineTo(bx+s*.5,by);ctx.lineTo(bx+s*.32,by+s*.14);
    ctx.lineTo(bx-s*.36,by+s*.14);ctx.fill();
    ctx.fillRect(bx,by-s,1.6,s);
    ctx.fillStyle='#fff4d9';
    ctx.beginPath();ctx.moveTo(bx-2,by-s);ctx.lineTo(bx-s*.45,by-4);ctx.lineTo(bx-2,by-4);ctx.fill();
  }
  if(rain) for(let i=0;i<180;i++){
    ctx.fillStyle='#ffffff66';
    ctx.fillRect(i*163%w,(i*73+t*260)%h,1,12);
  }
}
let lastFrame=0;
function animate(ms){
  if(!paused && ms-lastFrame>50){paint(ms);lastFrame=ms;}
  requestAnimationFrame(animate);
}
function clock(){
  byId('clock').textContent=new Date().toLocaleString('en-GB',{timeZone:'Asia/Karachi',
    weekday:'long',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' PKT';
}
byId('motion').textContent=paused?'▶':'Ⅱ';
byId('motion').onclick=()=>{
  paused=!paused;
  byId('motion').textContent=paused?'▶':'Ⅱ';
};
byId('units').onclick=()=>{
  fahrenheit=!fahrenheit;
  localStorage.units=fahrenheit?'F':'C';
  renderForecast();
};
function changeArea(){
  for(const id of ['reply','guessState','scores','profile','memoryResult','gameTitle']) byId(id).textContent='';
  byId('memory').replaceChildren();
  byId('guessForm').hidden=true;
  byId('guess').value='';
  drawPins();
  byId('clock').hidden=false;
  updateHeading();
  travel.value=0;
  byId("timeline").hidden=true;
  byId("pick").hidden=true;
  updatePair();
  byId("plans").replaceChildren();
  byId("heat").textContent="";
  selected=0;
  forecast=null;
  for(const id of ['degrees','range','metrics','days','hourly','sun']) byId(id).replaceChildren();
  byId('condition').textContent='Fetching forecast…';
  refresh();
};
measure.onchange=renderForecast;
byId('refresh').onclick=refresh;
window.addEventListener('resize',()=>paint(performance.now()));
clock();
setInterval(clock,15000);
setInterval(refresh,900000);
paint(0);
animate(0);

// Field notes use hourly model values for two fixed Karachi locations.
const departure = byId('departure');
const origin = byId('origin');
let fieldData;
const hourLabel = hour => String(hour).padStart(2,'0') + ':00';
for(let hour=0;hour<21;hour++) departure.add(new Option(hourLabel(hour),hour));
departure.value = Math.min(20, Number(localNow().slice(11,13)));
const degrees = value => value.toFixed(1)+'°C';

function readHours(hourly) {
  const hours = new Map();
  hourly.time.forEach((stamp,i)=>{
    const values = [hourly.apparent_temperature[i],hourly.relative_humidity_2m[i],hourly.wind_speed_10m[i]];
    if(values.every(Number.isFinite)) hours.set(stamp,values);
  });
  return hours;
}

function renderExperiments(){
  if(!fieldData) return;
  const {sites,date,now} = fieldData;
  const start = origin.selectedIndex;
  const site = sites[start];
  const destination = names()[1-start];
  const stamp = hour => date+'T'+hourLabel(hour);
  const scenarios = [0,1,2].map(delay=>{
    const hour = Number(departure.value)+delay;
    const from = site.get(stamp(hour));
    const to = sites[1-start].get(stamp(hour+1));
    if(!from || !to) return null;
    return {hour,peak:Math.max(from[0],to[0]),arrival:to[0]};
  });
  if(scenarios.every(Boolean)){
    const best = scenarios.reduce((a,b)=>a.peak<=b.peak?a:b);
    byId('shift').textContent = 'For a one-hour trip to '+destination+', '+hourLabel(best.hour)+
      ' gives the lowest peak feels-like temperature across the two endpoints. '+
      scenarios.map(s=>hourLabel(s.hour)+' → '+degrees(s.peak)).join(' · ')+
      '. Arrival feels like '+degrees(best.arrival)+'. Conditions along the route are excluded.';
  }else byId('shift').textContent='Some departure or arrival hours are missing.';
  const target = site.get(now);
  let best;
  if(target) for(const [stamp,values] of site){
    if(stamp.slice(0,10)>=date) continue;
    const score = values.reduce((total,v,i)=>total+Math.abs(v-target[i])/(i?5:1),0);
    if(!best || score<best.score) best={stamp,values,score};
  }
  const describe = v=>degrees(v[0])+' feels like · '+v[1]+'% humidity · '+v[2]+' km/h wind';
  byId('twin').textContent = best ? origin.value+' at '+now.slice(11)+' most closely resembles '+
    best.stamp.replace('T',' at ')+'. Today: '+describe(target)+'. Then: '+describe(best.values)+'.'
    : 'No complete comparison is available for this hour.';
}

let fieldRequest=0;
async function loadFieldNotes(){
  const token=++fieldRequest;
  byId('experiments').hidden=true;
  const button=byId('reloadLab');
  button.disabled=true;
  byId('labStatus').textContent='Matching modeled hours…';
  try{
    const data=await Promise.all([place,other].map(el=>areas[el.value].slice(1,3)).map(async ([latitude,longitude])=>{
      const params=new URLSearchParams({latitude,longitude,timezone:'Asia/Karachi',past_days:14,
        forecast_days:1,hourly:'apparent_temperature,relative_humidity_2m,wind_speed_10m'});
      const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params,{signal:AbortSignal.timeout(12000)});
      if(!response.ok) throw Error();
      return response.json();
    }));
    if(token!==fieldRequest) return;
    if(data[0].latitude===data[1].latitude && data[0].longitude===data[1].longitude) throw Error('same');
    const sites=data.map(d=>readHours(d.hourly));
    const now=localNow().slice(0,13)+':00';
    const date=now.slice(0,10);
    const switches=[];
    let previous=0, matched=0;
    const cells=Array.from({length:24},(_,hour)=>{
      const stamp=date+'T'+hourLabel(hour);
      const gap=sites[1].get(stamp)?.[0]-sites[0].get(stamp)?.[0];
      const side=Math.sign(gap);
      const name=names()[side>0?0:1];
      const cell=document.createElement('button');
      cell.textContent=String(hour).padStart(2,'0');
      cell.className=side>0?'clifton':side<0?'gulshan':'';
      cell.title=hourLabel(hour)+' · '+(side?name+' feels '+degrees(Math.abs(gap))+' cooler':
        gap===0?'Equal':'Missing');
      cell.setAttribute('aria-label',cell.title);
      cell.onclick=()=>{byId('crossings').textContent=cell.title+' · '+summary;};
      if(Number.isFinite(gap)){
        matched++;
        if(side && previous && side!==previous) switches.push(hourLabel(hour)+' '+name);
        if(side) previous=side;
      }else previous=0;
      return cell;
    });
    if(!matched) throw Error();
    const summary=switches.length?'Cooler side after each switch: '+switches.join(' · '):
      'No switch in the cooler side across consecutive available hours.';
    fieldData={sites,date,now};
    byId('strip').replaceChildren(...cells);
    byId('crossings').textContent=summary;
    byId('labStatus').textContent=date+' · '+matched+'/24 matched hours · Modeled feels-like °C · Select an hour to inspect the gap.';
    byId('experiments').hidden=false;
    renderExperiments();
  }catch(error){
    if(token!==fieldRequest) return;
    byId('labStatus').textContent=error.message==='same'?'Both areas share one weather grid point. Choose a more distant area.':'Field notes unavailable. Select Update to retry.';
    byId('experiments').hidden=true;
  }finally{if(token===fieldRequest) button.disabled=false;}
}
origin.onchange=renderExperiments;
departure.onchange=renderExperiments;
byId('reloadLab').onclick=loadFieldNotes;
let pairLoadedAt=0;
function loadPairIfNeeded(){
  if(!byId('areaView').hidden && Date.now()-pairLoadedAt>=900000){
    pairLoadedAt=Date.now();
    loadFieldNotes();
    compare();
  }
}
setInterval(loadPairIfNeeded,900000);

const other=byId('other');
const query=byId('query');
const locationStatus=byId('locationStatus');
const outage=byId('outage');
const names=()=>[place,other].map(el=>areas[el.value][0]);
const normalize=text=>text.toLowerCase().replace(/karachi|[^\p{L}\p{N}]/gu,'');
const directory=areas.map(([name,lat,lon,alias=''],index)=>({
  name,index,lat,lon,keys:[normalize(name),normalize(alias)]
})).sort((a,b)=>a.name.localeCompare(b.name));
for(const select of [place,other]){
  select.replaceChildren(...directory.map(row=>new Option(row.name,row.index)));
}
place.value='0';
other.value='1';
for(let hour=0;hour<24;hour++) outage.add(new Option(hourLabel(hour),hour));
outage.value=Number(localNow().slice(11,13));
outage.onchange=renderPlan;

function updatePair(){
  if(other.value===place.value) other.value=place.value==='0'?'1':'0';
  const [first,second]=names();
  origin.replaceChildren(new Option(first),new Option(second));
  byId('leftKey').textContent='00:00 · '+first+' in teal';
  byId('rightKey').textContent=second+' in amber · 23:00';
  byId('pair').textContent=first+' and '+second+' · Modeled hourly conditions';
  byId('legend').textContent='🟢 '+first+'　 🟠 '+second;
  byId('leftHead').textContent=first;
  byId('rightHead').textContent=second;
  pairLoadedAt=0;
  loadPairIfNeeded();
}
let locationRequest=0;
function chooseArea(index,message){
  locationRequest++;
  place.value=index;
  query.value='';
  locationStatus.textContent=message;
  changeArea();
}
place.onchange=()=>chooseArea(place.value,'Selected '+place.selectedOptions[0].text);
other.onchange=updatePair;
function locate(){
  const token=++locationRequest;
  locationStatus.textContent='Finding your nearest mapped area…';
  function unavailable(){
    if(token===locationRequest) locationStatus.textContent='Location unavailable. Allow location access or select an area from the list.';
  }
  if(!navigator.geolocation) return unavailable();
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if(token!==locationRequest) return;
    let nearest, distance=Infinity;
    for(const row of directory){
      const km=Math.hypot((coords.latitude-row.lat)*111,(coords.longitude-row.lon)*101);
      if(km<distance){distance=km;nearest=row;}
    }
    if(distance>10 || coords.accuracy>10000){
      locationStatus.textContent='No reliable nearby Karachi match. Choose an area manually.';
      return;
    }
    chooseArea(nearest.index,'Approximate location · '+nearest.name+' · '+distance.toFixed(1)+' km from mapped point. Change the selection if needed.');
  },unavailable,{timeout:10000,maximumAge:60000});
}
byId('gps').onclick=locate;
function suggestions(){
  const key=normalize(query.value);
  if(!key) return [];
  return directory.filter(r=>r.keys.some(k=>k.includes(key)))
    .sort((a,b)=>a.name.length-b.name.length);
}
query.oninput=()=>{
  locationRequest++;
  byId('suggestions').replaceChildren(...suggestions().slice(0,14).map(r=>new Option(r.name,r.name)));
};
byId('finder').onsubmit=event=>{
  event.preventDefault();
  const key=normalize(query.value);
  if(!key){query.focus();locationStatus.textContent='Enter an area or choose Use my location.';return;}
  const matches=suggestions();
  const exact=matches.find(row=>row.keys.includes(key));
  if(exact||matches.length===1){
    const row=exact||matches[0];
    chooseArea(row.index,'Selected '+row.name);
  }else if(matches.length){
    locationStatus.textContent='Several areas match. Choose a suggestion or use Locate me.';
  }else locate();
};
locationStatus.textContent='Showing '+areas[place.value][0]+'. Search above to change area. If there’s no match, we’ll try your device location.';

function renderPlan(){
  if(!forecast) return;
  pickWindow();
  const h=forecast.hourly;
  const from=Number(forecast.current.time.slice(11,13));
  const windows=[];
  for(let i=from;i<from+6;i++){
    const chance=h.precipitation_probability[i], heat=h.apparent_temperature[i];
    if(Number.isFinite(chance)&&Number.isFinite(heat)) windows.push({i,chance,heat});
  }
  windows.sort((a,b)=>a.chance-b.chance||a.heat-b.heat);
  const best=windows[0];
  const rain=h.precipitation.slice(from,from+6);
  const heading=forecast.current.time.slice(0,10);
  const data=[
    ['Bike & bus departures',best ? 'Lowest rain chance in six hours, with cooler ties first: '+h.time[best.i].replace('T',' ')+' · '+best.chance+'% · feels like '+temp(best.heat):'No complete hours'],
    ['Monsoon outlook',rain.every(Number.isFinite)?rain.reduce((sum,n)=>sum+n,0).toFixed(1)+' mm over six hours from '+hourLabel(from)+' · '+rain.filter(n=>n>0).length+' wet hours':'Rain estimates unavailable']
  ];
  byId('plans').replaceChildren(...data.map(([title,text])=>{
    const article=document.createElement('article');
    const label=document.createElement('b');
    label.textContent=title;
    article.append(label,document.createElement('br'),text);
    return article;
  }));
  const start=Number(outage.value);
  const hours=h.apparent_temperature.slice(start,start+3);
  byId('heat').textContent=heading+' · Outdoor feels-like temperature during a three-hour load-shedding window: '+
    hours.map((v,i)=>time(h.time[start+i])+' '+(Number.isFinite(v)?temp(v):'—')).join(' → ');
}

const travel=byId('travel');
let mode=localStorage.coastMode || 'ride';
let saved=JSON.parse(localStorage.coastPins || '[]').filter(id=>areas[id]);
let recommended;
function drawPins(){
  const pin=document.createElement('button');
  pin.textContent=saved.includes(place.value)?'★ Saved':'☆ Save area';
  pin.onclick=()=>{
    saved=saved.includes(place.value)?saved.filter(id=>id!==place.value):[place.value,...saved];
    localStorage.coastPins=JSON.stringify(saved);
    drawPins();
  };
  byId('pins').replaceChildren(pin,...saved.map(id=>{
    const button=document.createElement('button');
    button.textContent=areas[id][0];
    button.classList.toggle('active',id===place.value);
    button.onclick=()=>chooseArea(id,'Saved area · '+areas[id][0]);
    return button;
  }));
}

function baseHour(){
  return Number(forecast.current.time.slice(11,13));
}
function previewConditions(){
  if(!forecast || travel.value==='0') return null;
  const index=baseHour()+Number(travel.value);
  const hourly=forecast.hourly;
  return Object.fromEntries(['time','temperature_2m','weather_code','is_day','cloud_cover','apparent_temperature',
    'wind_speed_10m','precipitation_probability'].map(key=>[key,hourly[key][index]]));
}
function showHour(){
  if(!forecast) return;
  const preview=previewConditions();
  const current=preview || forecast.current;
  const day=forecast.daily;
  byId('timeline').hidden=false;
  byId('previewTime').textContent=preview?'Forecast · '+dayName(preview.time.slice(0,10))+' '+time(preview.time)+' PKT':'Slide to see later hours';
  byId('resetTime').disabled=!preview;
  byId('clock').hidden=!!preview;
  byId('degrees').textContent=temp(current.temperature_2m);
  byId('condition').textContent=(preview?'Forecast · '+dayName(current.time.slice(0,10))+' '+time(current.time)+' · ':'')+weather(current.weather_code,current.is_day)[1];
  byId('range').textContent='Feels like '+temp(current.apparent_temperature)+(preview?
    ' · Rain '+current.precipitation_probability+'% · Wind '+current.wind_speed_10m+' km/h':
    ' · High '+temp(day.temperature_2m_max[0])+' · Low '+temp(day.temperature_2m_min[0]));
  travel.style.setProperty('--progress',Number(travel.value)/23*100+'%');
  paint(performance.now());
}
travel.oninput=showHour;
byId('resetTime').onclick=()=>{travel.value=0;showHour();};
function pickWindow(){
  const h=forecast.hourly;
  const duration=mode==='laundry'?3:1;
  const candidates=[];
  for(let offset=1;offset<=23;offset++){
    const index=baseHour()+offset;
    const hour=Number(time(h.time[index]).slice(0,2));
    if(mode==='walk' && (hour<17 || hour>21)) continue;
    if(mode==='laundry' && !h.is_day.slice(index,index+duration).every(Boolean)) continue;
    const rain=Math.max(...h.precipitation_probability.slice(index,index+duration));
    const heat=Math.max(...h.apparent_temperature.slice(index,index+duration));
    if(Number.isFinite(rain)&&Number.isFinite(heat)) candidates.push({offset,index,rain,heat});
  }
  candidates.sort((a,b)=>a.rain-b.rain || (mode==='laundry'?a.index-b.index:a.heat-b.heat));
  recommended=candidates[0];
  byId('pick').hidden=!recommended;
  if(!recommended) return;
  const {index,rain,heat}=recommended;
  const label=byId('activity').querySelector('[data-mode="'+mode+'"]').textContent;
  byId('slot').textContent=label+' · '+dayName(h.time[index].slice(0,10))+' '+time(h.time[index])+' – '+time(h.time[index+duration])+' PKT';
  byId('why').textContent=mode==='laundry'?
    'Three daylight hours with the lowest chance of rain ('+rain+'%). If times tie, we show the earliest.':
    'Lowest chance of rain ('+rain+'%)'+(mode==='walk'?' for 5–10 pm':'')+
    ', then lowest feels-like temperature ('+temp(heat)+').';
  byId('share').textContent='Copy plan';
}
for(const button of byId('activity').children){
  button.classList.toggle('chosen',button.dataset.mode===mode);
  button.onclick=()=>{
    mode=button.dataset.mode;
    localStorage.coastMode=mode;
    for(const tab of byId('activity').children) tab.classList.toggle('chosen',tab===button);
    if(forecast) pickWindow();
  };
}
byId('previewSlot').onclick=()=>{
  travel.value=recommended.offset;
  showHour();
  location.hash='today';
};
byId('share').onclick=async()=>{
  const message=[names()[0]+', Karachi',byId('slot').textContent,byId('why').textContent,
    'Forecast via Karachi Ki Hawa · Open-Meteo'].join('\n');
  try{
    await navigator.clipboard.writeText(message);
    byId('share').textContent='Copied ✓';
  }catch{window.prompt('Copy this plan',message);}
};
if(saved.length) {
  place.value=saved[0];
  locationStatus.textContent='Saved area · '+areas[place.value][0];
}
function updateHeading(){
  const area=areas[place.value][0];
  byId('compareHeading').textContent=area;
  byId('daily').querySelector('h2').textContent='Plan your day in '+area;
}
function setView(){
  const hash=location.hash.slice(1);
  const view=hash==='explore'?'explore':['lab','compare'].includes(hash)?'compare':hash==='daily'?'daily':'today';
  byId('today').hidden=view!=='today';
  byId('daily').hidden=view!=='daily';
  byId('explore').hidden=view!=='explore';
  if(view==='explore') showCity();
  byId('areaView').hidden=view!=='compare';
  for(const link of document.querySelectorAll('.views a')){
    if(link.hash==='#'+view) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  if(view==='compare'){loadPairIfNeeded();draw();}
  window.scrollTo(0,0);
}
for(const link of document.querySelectorAll('.views a')){
  link.addEventListener('click',event=>{
    if(link.hash===location.hash){
      event.preventDefault();
      setView();
    }
  });
}
window.addEventListener('hashchange',setView);
// The city view uses one multi-location request only when opened.
const cityNames=['Clifton','Korangi','Saddar','Gulshan-e-Iqbal','North Nazimabad',
  'Bahria Town Karachi','Malir','Baldia Town','Surjani Town','Port Qasim','Hawksbay','Landhi'];
const cityIds=cityNames.map(name=>areas.findIndex(row=>row[0]===name)).filter(id=>id>=0);
let cityData,cityMap,markers,cityLoaded=0;
function openCity(index){
  chooseArea(String(index),'Selected '+areas[index][0]);
  location.hash='today';
}
function drawCity(){
  if(!cityData) return;
  const metric=byId('layer').value;
  const rain=metric==='precipitation_probability';
  const hour=Number(byId('mapTime').value);
  const points=cityData.map((data,i)=>({id:cityIds[i],value:data.hourly[metric][hour]}))
    .filter(point=>Number.isFinite(point.value)).sort((a,b)=>a.value-b.value);
  markers?.clearLayers();
  byId('mapInfo').textContent=points.length+' areas · '+byId('mapTime').selectedOptions[0].text+
    ' PKT · '+(rain?'Darker blue means higher rain chance.':'Orange indicates warmer areas, teal cooler ones.');
  byId('cityList').replaceChildren(...points.map(({id,value})=>{
    const [name,lat,lon]=areas[id];
    const label=rain?value+'%':temp(value);
    const button=document.createElement('button');
    button.textContent=name+' · '+label;
    button.onclick=()=>openCity(id);
    if(markers){
      const min=points[0].value,max=points.at(-1).value;
      const fraction=max===min?0.5:(value-min)/(max-min);
      const color=rain?'hsl(211 80% '+(48-value*.23)+'%)':
        fraction<.33?'#087269':fraction>.66?'#b5471b':'#425474';
      const icon=L.divIcon({className:'cityPin',iconSize:[50,30],
        html:'<span style="background:'+color+'">'+label+'</span>'});
      L.marker([lat,lon],{icon,title:name,alt:name+' '+label})
        .bindTooltip(name).on('click',button.onclick).addTo(markers);
    }
    return button;
  }));
}
async function showCity(){
  if(cityMap) requestAnimationFrame(()=>cityMap.invalidateSize());
  if(cityData && Date.now()-cityLoaded<900000){drawCity();return;}
  const retry=byId('retryMap');
  if(retry.disabled) return;
  retry.disabled=true;
  byId('mapInfo').textContent='Loading hourly forecasts…';
  try{
    const params=new URLSearchParams({latitude:cityIds.map(i=>areas[i][1]).join(','),
      longitude:cityIds.map(i=>areas[i][2]).join(','),timezone:'Asia/Karachi',
      forecast_hours:24,hourly:'temperature_2m,apparent_temperature,precipitation_probability'});
    const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params,{signal:AbortSignal.timeout(14000)});
    if(!response.ok) throw Error();
    const records=await response.json();
    if(records.length!==cityIds.length || !records.every(r=>r.hourly?.time?.length)) throw Error();
    cityData=records;
    cityLoaded=Date.now();
    byId('mapTime').replaceChildren(...records[0].hourly.time.map((stamp,i)=>
      new Option(dayName(stamp.slice(0,10))+' '+time(stamp),i)));
    if(window.L && !cityMap){
      cityMap=L.map('cityMap',{scrollWheelZoom:false}).fitBounds(cityIds.map(i=>areas[i].slice(1,3)),{padding:[32,32]});
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
      }).addTo(cityMap);
      markers=L.layerGroup().addTo(cityMap);
    }
    byId('cityMap').hidden=!cityMap;
    drawCity();
  }catch{
    byId('mapInfo').textContent=cityData?'Update unavailable. Showing the previous forecast.':'City data unavailable. Please try Refresh.';
  }finally{retry.disabled=false;}
}
byId('retryMap').onclick=()=>{cityLoaded=0;showCity();};
byId('mapTime').onchange=drawCity;
byId('layer').onchange=drawCity;

// Roman Urdu answers are calculated locally from the selected area's forecast.
function answerQuestion(question){
  const result=byId('reply');
  if(!forecast){result.textContent='Forecast abhi available nahi hai.';return;}
  const text=question.toLowerCase();
  const tomorrow=/\b(kal|tomorrow)\b/.test(text);
  const evening=/shaam|sham|evening/.test(text);
  const morning=/subah|subha|morning/.test(text);
  const start=(tomorrow?24:0)+(evening?17:morning?6:0);
  const end=(tomorrow?24:0)+(evening?22:morning?12:24);
  const first=tomorrow?start:Math.max(baseHour(),start);
  const h=forecast.hourly;
  const hours=[];
  for(let i=first;i<end;i++){
    const chance=h.precipitation_probability[i], heat=h.apparent_temperature[i], wind=h.wind_speed_10m[i];
    if([chance,heat,wind].every(Number.isFinite)) hours.push({chance,heat,wind,stamp:h.time[i]});
  }
  if(!hours.length){result.textContent='Is waqt ke liye data nahi hai. Kal ka poochhein.';return;}
  let field,format;
  if(/bike|ride|walk|nikl|nikal/.test(text)){
    hours.sort((a,b)=>a.chance-b.chance||a.heat-b.heat);
    const best=hours[0];
    result.textContent=names()[0]+' · '+best.stamp.replace('T',' ')+' PKT par baarish ka imkaan sab se kam hai ('+
      best.chance+'%). Garmi '+temp(best.heat)+' mehsoos hogi. Barabar chance ho to thanda waqt chuna hai.';
    return;
  }
  if(/barish|baarish|rain|barsat/.test(text)){field='chance';format=v=>'baarish ka imkaan '+v+'%';}
  else if(/hawa|wind/.test(text)){field='wind';format=v=>'hawa ki raftaar '+v+' km/h';}
  else if(/gar[ma]|garmi|heat|temp|tapish/.test(text)){field='heat';format=v=>'mehsoos hone wala darja hararat '+temp(v);}
  else {result.textContent='Baarish, garmi, hawa ya bike ride ka poochhein. Neeche misaalein hain.';return;}
  const peak=hours.reduce((a,b)=>a[field]>=b[field]?a:b);
  result.textContent=names()[0]+' · '+peak.stamp.slice(0,10)+' · '+time(hours[0].stamp)+' se '+time(hours.at(-1).stamp)+
    ' PKT ke darmiyan sab se zyada '+format(peak[field])+' ('+time(peak.stamp)+').';
}
byId('askLocal').onsubmit=e=>{e.preventDefault();answerQuestion(byId('question').value);};
for(const button of byId('examples').children) button.onclick=()=>{
  byId('question').value=button.textContent;
  answerQuestion(button.textContent);
};

// A guess is locked per place and date on this device. Grade against modeled daily highs.
function renderGame(){
  if(!forecast) return;
  if(forecast.daily.time[0]!==localNow().slice(0,10)){
    byId('guessForm').hidden=true;
    byId('guessState').textContent='Refresh the forecast before guessing.';
    return;
  }
  const date=forecast.daily.time[1];
  const key='coastGuess:'+place.value+':';
  const guess=localStorage.getItem(key+date);
  byId('gameTitle').textContent='Guess the high in '+names()[0]+' for '+date+' (°C)';
  byId('guessForm').hidden=guess!==null;
  byId('guessState').textContent=guess===null?'One guess per day and area on this device.':'Your guess is locked at '+guess+'°C. Return after '+date+' for the result.';
  const results=[];
  for(let i=0;i<forecast.history.time.length;i++){
    const past=forecast.history.time[i];
    if(past>=localNow().slice(0,10)) continue;
    const savedGuess=localStorage.getItem(key+past);
    const high=forecast.history.temperature_2m_max[i];
    if(savedGuess!==null && Number.isFinite(high)){
      results.push(past+' · You guessed '+savedGuess+'°C · Model high '+high+'°C · Off by '+Math.abs(high-Number(savedGuess)).toFixed(1)+'°C');
    }
  }
  byId('scores').textContent=results.join(' / ');
}
byId('guessForm').onsubmit=e=>{
  e.preventDefault();
  if(!forecast || forecast.daily.time[0]!==localNow().slice(0,10)) return;
  const key='coastGuess:'+place.value+':'+forecast.daily.time[1];
  if(localStorage.getItem(key)===null) localStorage.setItem(key,byId('guess').value);
  renderGame();
};

function renderMemory(){
  const history=forecast.history;
  const highs=history.temperature_2m_max.filter(Number.isFinite);
  const lows=history.temperature_2m_min.filter(Number.isFinite);
  const average=values=>temp(values.reduce((total,value)=>total+value,0)/values.length);
  byId('profile').textContent=highs.length && lows.length ?
    names()[0]+' · Average daily high '+average(highs)+' · Average low '+average(lows)+
    ' · Hottest day '+history.time[history.temperature_2m_max.indexOf(Math.max(...highs))] :
    'Incomplete weather history.';
  const menu=byId('memory');
  const previous=menu.value;
  menu.replaceChildren(...history.time.map(date=>new Option(date,date)).reverse());
  if(history.time.includes(previous)) menu.value=previous;
  menu.onchange=()=>{
    const i=history.time.indexOf(menu.value);
    const low=history.temperature_2m_min[i], high=history.temperature_2m_max[i];
    byId('memoryResult').textContent=Number.isFinite(low)&&Number.isFinite(high)?
      'Modeled low '+temp(low)+' · High '+temp(high)+' · '+weather(history.weather_code[i])[1]:
      'Incomplete data for this date.';
  };
  menu.onchange();
}

setView();
changeArea();



