const http=require('http'),fs=require('fs'),path=require('path'),{WebSocketServer}=require('ws');
const PORT=process.env.PORT||3000,MIMIC=20000,VOTE=15000;
const PROMPTS=["قطة نعسانة سمعت باب الثلاجة يُفتح","نادل يحمل ١٠ أطباق في عاصفة","روبوت يتعلم الرقص","طفل يأكل ليمونة","ديناصور يحاول ترتيب السرير","بطل خارق عالق في باب دوّار","جدّة في الملاهي على الأفعوانية","بطريق متأخر عن اجتماع","شخص داس على قطعة ليغو","طاهٍ أسقط الكعكة للتو","رائد فضاء ضبابت خوذته","كلب رأى سنجابًا","شخص يحاول ركن حافلة","نينجا عطس وهو يتسلل","صغير زرافة يمشي على الجليد","قرصان يخاف من الماء","ساحر انقلبت تعويذته عليه","ممثل صامت محبوس في صندوق غير مرئي","عريس نسي كلمات النذر","شخص يحاول إمساك بعوضة في الظلام"];
const rooms={};let nid=1;
const srv=http.createServer((q,r)=>fs.readFile(path.join(__dirname,'index.html'),(e,d)=>{r.writeHead(e?500:200,{'Content-Type':'text/html; charset=utf-8'});r.end(d)}));
const wss=new WebSocketServer({server:srv});
const get=c=>rooms[c]||(rooms[c]={code:c,players:new Map(),phase:'lobby',round:0,prompt:'',endsAt:0,winners:[],used:[],host:null});
function push(R){
  const now=Date.now();
  const list=[...R.players.entries()].map(([id,p])=>({id,name:p.name,pts:p.pts,voted:p.vote!=null}));
  for(const [id,p] of R.players){
    if(p.ws.readyState===1)p.ws.send(JSON.stringify({you:id,phase:R.phase,round:R.round,prompt:R.prompt,left:Math.max(0,R.endsAt-now),winners:R.winners,host:R.host,myVote:p.vote,players:list}));
  }
}
function start(R){
  let pool=PROMPTS.filter(x=>!R.used.includes(x));if(!pool.length){R.used=[];pool=PROMPTS}
  R.prompt=pool[Math.floor(Math.random()*pool.length)];R.used.push(R.prompt);
  R.round++;R.phase='mimic';R.endsAt=Date.now()+MIMIC;R.winners=[];
  for(const p of R.players.values())p.vote=null;
  push(R);
}
function tally(R){
  const t={};
  for(const [id,p] of R.players)if(p.vote!=null&&p.vote!==id&&R.players.has(p.vote))t[p.vote]=(t[p.vote]||0)+1;
  const max=Math.max(0,...Object.values(t));
  R.winners=[];
  for(const [id,p] of R.players){p.pts+=t[id]||0;if(max>0&&t[id]===max)R.winners.push(id)}
  R.phase='result';R.endsAt=0;push(R);
}
wss.on('connection',ws=>{
  const id=String(nid++);let R=null;
  ws.on('message',raw=>{
    let m;try{m=JSON.parse(raw)}catch(e){return}
    if(m.type==='join'&&!R){
      const code=String(m.room||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8);
      const name=String(m.name||'').trim().slice(0,16);
      if(!code||!name)return;
      R=get(code);R.players.set(id,{ws,name,pts:0,vote:null});
      if(!R.host)R.host=id;push(R);
    }else if(R&&m.type==='start'&&R.host===id&&(R.phase==='lobby'||R.phase==='result'))start(R);
    else if(R&&m.type==='vote'&&R.phase==='vote'&&m.target!==id&&R.players.has(m.target)){R.players.get(id).vote=m.target;push(R)}
  });
  ws.on('close',()=>{
    if(!R)return;R.players.delete(id);
    if(!R.players.size){delete rooms[R.code];return}
    if(R.host===id)R.host=R.players.keys().next().value;
    push(R);
  });
});
setInterval(()=>{
  const now=Date.now();
  for(const R of Object.values(rooms)){
    if(R.phase==='mimic'){if(now>=R.endsAt){R.phase='vote';R.endsAt=now+VOTE}push(R)}
    else if(R.phase==='vote'){
      const all=[...R.players.values()].every(p=>p.vote!=null);
      if(now>=R.endsAt||(all&&R.players.size>1))tally(R);else push(R);
    }
  }
},500);
srv.listen(PORT,()=>console.log('Mimic Party on port '+PORT));
