// 投稿を1件、受け口に入れる。公開鍵で閉じるだけなので、これまでの投稿は読めない。
// 使い方: node tools/post.mjs --day today|tomorrow|YYYY-MM-DD|stock [--title 題] [--text-file 文字.txt] [--photo 写真 ...] [--clear all,h,t,a,p] [--drop 1,2] [--dry]
import {webcrypto as W} from "node:crypto";
import {execFileSync as x} from "node:child_process";
import {readFileSync as rd,writeFileSync as wr,existsSync as ex,mkdtempSync as mk,rmSync as rm} from "node:fs";
import {dirname,join,resolve} from "node:path";import {fileURLToPath} from "node:url";import {tmpdir} from "node:os";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),".."),IN=join(ROOT,"msg/in.json"),te=new TextEncoder(),b64=a=>Buffer.from(a).toString("base64");
const git=(...a)=>x("git",["-C",ROOT,...a],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const o={photo:[]},a=process.argv.slice(2);for(let i=0;i<a.length;i++){const k=a[i].replace(/^--/,"");if(k==="dry")o.dry=true;else if(k==="photo")o.photo.push(resolve(a[++i]));else if(["day","title","text-file","clear","drop"].includes(k))o[k]=a[++i];else{console.error("わからない指定: "+a[i]);process.exit(2)}}
const jst=n=>new Date(Date.now()+(5+24*n)*36e5).toISOString().slice(0,10),/* 日本時間。朝4時までは前の日 */day={today:jst(0),tomorrow:jst(1)}[o.day]||o.day;
const die=m=>{console.error("中止: "+m);process.exit(1)};
if(day!=="stock"&&!/^\d{4}-\d\d-\d\d$/.test(day||""))die("--day に today / tomorrow / YYYY-MM-DD / stock を指定");
const text=o["text-file"]?rd(o["text-file"],"utf8").replace(/\r/g,"").trim():"",title=(o.title||"").trim();
const clear=(o.clear||"").split(",").filter(Boolean),drop=(o.drop||"").split(",").filter(Boolean).map(Number);
if(clear.some(k=>!["all","h","t","a","p"].includes(k)))die("--clear は all,h,t,a,p");
if(!text&&!title&&!o.photo.length&&!clear.length&&!drop.length)die("入れるものがありません");
if(day==="stock"&&!text&&!o.photo.length)die("作り置きには文字か写真が必要");
if(text.length>1000)die("文字は1000字まで");if(title.length>30)die("タイトルは30字まで");if(o.photo.length>4)die("写真は1回4枚まで");
const rnd=n=>{const c="abcdefghijklmnopqrstuvwxyz0123456789";let s="";while(s.length<n)for(const b of W.getRandomValues(new Uint8Array(32)))if(b<252&&s.length<n)s+=c[b%36];return s};
const gcm=async(k,d)=>{const iv=W.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await W.subtle.encrypt({name:"AES-GCM",iv},k,d)),r=new Uint8Array(12+c.length);r.set(iv);r.set(c,12);return r};
const files=[],p=[],tmp=mk(join(tmpdir(),"sora-"));
for(const f of o.photo){if(!ex(f))die("写真がない: "+f);const out=join(tmp,rnd(8)+".jpg"),z=JSON.parse(x("python3",[join(ROOT,"tools/photo.py"),f,out],{encoding:"utf8"}));
  const raw=W.getRandomValues(new Uint8Array(32)),k=await W.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt"]),id=rnd(12);files.push([id,await gcm(k,rd(out))]);p.push({id,w:z.w,h:z.h,k:b64(raw)})}
rm(tmp,{recursive:true,force:true});
const op={v:1,...(day==="stock"?{stock:1,id:rnd(8)}:{day}),...(title?{h:title}:{}),...(text?{t:text}:{}),...(p.length?{p}:{}),...(clear.length?{clear}:{}),...(drop.length?{drop}:{})};
console.log(`日付: ${day} / 題: ${title||"なし"} / 文字: ${text.length}字 / 写真: ${p.length}枚${clear.length?" / 消す: "+clear:""}${drop.length?" / 外す写真: "+drop:""}`);
if(o.dry){console.log("試しなので送っていません");process.exit(0)}
if(git("status","--porcelain"))die("作業中の変更が残っています");
const C={name:"ECDH",namedCurve:"P-256"};
for(let n=0;n<4;n++){
  git("fetch","-q","origin","main");git("checkout","-q","-B","main","origin/main");
  const pf=join(ROOT,"msg/claude.pub.json");if(!ex(pf))die("まだ準備されていません。投稿ページで「Claudeから送れるようにする」を押してもらってください");
  const pub=await W.subtle.importKey("jwk",JSON.parse(rd(pf,"utf8")).jwk,C,false,[]),e=await W.subtle.generateKey(C,true,["deriveBits"]);
  const hk=await W.subtle.importKey("raw",await W.subtle.deriveBits({name:"ECDH",public:pub},e.privateKey,256),"HKDF",false,["deriveKey"]);
  const k=await W.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:new Uint8Array(0),info:te.encode("sorame-in")},hk,{name:"AES-GCM",length:256},false,["encrypt"]);
  const q=ex(IN)?JSON.parse(rd(IN,"utf8")):{v:1,e:[]};q.e.push({epk:b64(await W.subtle.exportKey("raw",e.publicKey)),data:b64(await gcm(k,te.encode(JSON.stringify(op))))});
  wr(IN,JSON.stringify(q));for(const[id,d]of files)wr(join(ROOT,`msg/${id}.bin`),d);
  git("add","msg");git("-c","user.name=sora-no-meyasu","-c","user.email=yyuueva-ai@users.noreply.github.com","commit","-qm","更新");
  try{git("push","-q","origin","main");console.log("送りました。1〜数分でアプリに出ます");process.exit(0)}
  catch(err){const m=String(err.stderr||err);if(!/fetch first|non-fast-forward|rejected|cannot lock/i.test(m)){git("checkout","-q","-B","main","origin/main");die("送れませんでした: "+m.slice(0,300))}}
  await new Promise(z=>setTimeout(z,1500*(n+1)));
}
git("checkout","-q","-B","main","origin/main");die("他の書き込みと重なり続けました。もう一度実行してください");
