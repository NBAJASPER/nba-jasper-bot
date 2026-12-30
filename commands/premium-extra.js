import crypto from 'crypto';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { cmd } from '../lib/command.js';
import { downloadMedia } from '../lib/media.js';
const notes=new Map(),expenses=new Map(),birthdays=new Map();
const gate=ctx=>ctx.isPremium?true:(ctx.reply('🔒 Premium only. Use .pay to upgrade.'),false);
const key=ctx=>String(ctx.sender||'');
async function stickerTo(ctx,gif){if(!gate(ctx))return;const q=ctx.quoted;if(!q?.message?.stickerMessage)return ctx.reply('Reply to an animated sticker.');const buf=await downloadMedia(q);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stk-'));const inp=path.join(dir,'in.webp'),out=path.join(dir,gif?'out.gif':'out.mp4');fs.writeFileSync(inp,buf);await new Promise((res,rej)=>execFile('ffmpeg',['-y','-i',inp,...(gif?['-vf','fps=15,scale=320:-1:flags=lanczos']:['-movflags','faststart','-pix_fmt','yuv420p','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2']),out],e=>e?rej(e):res()));await ctx.send(gif?{video:fs.readFileSync(out),gifPlayback:true}:{video:fs.readFileSync(out)});fs.rmSync(dir,{recursive:true,force:true});}
export default [
cmd({name:'tovid',aliases:['tovideo','stickertovid'],category:'Premium',desc:'Animated sticker to video (premium)'},ctx=>stickerTo(ctx,false)),
cmd({name:'togif',aliases:['stickertogif'],category:'Premium',desc:'Animated sticker to GIF (premium)'},ctx=>stickerTo(ctx,true)),
cmd({name:'remind',aliases:['reminder'],category:'Premium',desc:'Reminder: .remind 10m text (premium)'},async ctx=>{if(!gate(ctx))return;const m=ctx.text.match(/^(\d+)([smh])\s+(.+)/);if(!m)return ctx.reply('Use .remind 10m drink water');const ms=+m[1]*({s:1e3,m:6e4,h:36e5}[m[2]]);if(ms>864e5)return ctx.reply('Max 24h');setTimeout(()=>ctx.sock.sendMessage(ctx.sender,{text:'⏰ Reminder: '+m[3]}).catch(()=>{}),ms).unref?.();ctx.reply('⏰ Reminder set.');}),
cmd({name:'note',aliases:['notes','vault'],category:'Premium',desc:'Notes vault: .note add/list/clear (premium)'},async ctx=>{if(!gate(ctx))return;const a=notes.get(key(ctx))||[];if(ctx.text.startsWith('add '))a.push(ctx.text.slice(4));else if(ctx.text==='clear')a.length=0;notes.set(key(ctx),a);ctx.reply(a.length?a.map((n,i)=>i+1+'. '+n).join('\n'):'No notes. .note add text');}),
cmd({name:'expense',aliases:['expenses'],category:'Premium',desc:'Expense tracker: .expense add 500 food/list/clear (premium)'},async ctx=>{if(!gate(ctx))return;const a=expenses.get(key(ctx))||[];const m=ctx.text.match(/^add\s+(\d+(?:\.\d+)?)\s*(.*)/);if(m)a.push({amt:+m[1],what:m[2]||'misc'});else if(ctx.text==='clear')a.length=0;expenses.set(key(ctx),a);ctx.reply('💰 Total: '+a.reduce((s,x)=>s+x.amt,0)+'\n'+a.map(x=>x.amt+' '+x.what).join('\n'));}),
cmd({name:'passgen',aliases:['password'],category:'Premium',desc:'Password generator (premium)'},async ctx=>{if(!gate(ctx))return;const n=Math.min(64,Math.max(8,parseInt(ctx.text)||16));ctx.reply(crypto.randomBytes(n).toString('base64url').slice(0,n));}),
cmd({name:'age',category:'Premium',desc:'Age calculator YYYY-MM-DD (premium)'},async ctx=>{if(!gate(ctx))return;const d=new Date(ctx.text);if(isNaN(d))return ctx.reply('Use .age 2000-01-31');const now=new Date();let y=now.getFullYear()-d.getFullYear();if(now<new Date(now.getFullYear(),d.getMonth(),d.getDate()))y--;ctx.reply('🎂 Age: '+y);}),
cmd({name:'poll',category:'Premium',desc:'Poll: .poll Question | A | B (premium)'},async ctx=>{if(!gate(ctx))return;const p=ctx.text.split('|').map(s=>s.trim()).filter(Boolean);if(p.length<3)return ctx.reply('Use .poll Question | A | B');await ctx.sock.sendMessage(ctx.chat,{poll:{name:p[0],values:p.slice(1),selectableCount:1}});}),
cmd({name:'giveaway',aliases:['picker'],category:'Premium',desc:'Giveaway picker (premium)'},async ctx=>{if(!gate(ctx))return;const p=ctx.text.split(/[,\n]/).map(s=>s.trim()).filter(Boolean);if(p.length<2)return ctx.reply('Use .giveaway name1, name2');ctx.reply('🏆 Winner: '+p[crypto.randomInt(p.length)]);}),
cmd({name:'birthday',category:'Premium',desc:'Birthday reminder store (premium)'},async ctx=>{if(!gate(ctx))return;if(ctx.text)birthdays.set(key(ctx),ctx.text);ctx.reply('🎂 Birthday: '+(birthdays.get(key(ctx))||'set with .birthday YYYY-MM-DD'));}),
cmd({name:'caption',category:'Premium',desc:'Caption generator (premium)'},async ctx=>{if(!gate(ctx))return;ctx.reply('✨ '+(ctx.text||'Living my best life')+' ✨\n#NBAJasper #Premium #Vibes');}),
];
