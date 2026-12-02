require('dotenv').config();
const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const path = require('path');

const app = express();
const db = new Database(process.env.DB_FILE || './data/maruti.sqlite');
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS appointments (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 reference TEXT UNIQUE NOT NULL,
 name TEXT NOT NULL,
 mobile TEXT NOT NULL,
 email TEXT,
 service TEXT NOT NULL,
 request_type TEXT NOT NULL,
 preferred_date TEXT NOT NULL,
 preferred_slot TEXT NOT NULL,
 contact_mode TEXT,
 note TEXT,
 status TEXT NOT NULL DEFAULT 'Enquiry received',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

app.disable('x-powered-by');
app.use(helmet({
 contentSecurityPolicy: {
  directives: {
   defaultSrc: ["'self'"],
   styleSrc: ["'self'", "'unsafe-inline'"],
   scriptSrc: ["'self'", "'unsafe-inline'"],
   imgSrc: ["'self'", "data:"],
   connectSrc: ["'self'"],
   frameAncestors: ["'none'"]
  }
 }
}));
app.use(express.json({limit:'20kb'}));
app.use(express.urlencoded({extended:false,limit:'10kb'}));

const isProd = process.env.NODE_ENV === 'production';
if (isProd) app.set('trust proxy', 1);
app.use(session({
 store: new SQLiteStore({db:'sessions.sqlite', dir:process.env.DATA_DIR || './data'}),
 secret: process.env.SESSION_SECRET || 'CHANGE_THIS_BEFORE_DEPLOYMENT',
 resave: false,
 saveUninitialized: false,
 cookie: {httpOnly:true, secure:isProd, sameSite:'strict', maxAge: 2*60*60*1000}
}));

const bookingLimiter = rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:true,legacyHeaders:false});
const loginLimiter = rateLimit({windowMs:15*60*1000,limit:5,standardHeaders:true,legacyHeaders:false});
const statuses = ['Enquiry received','Processing','Completed','Cancelled'];
const services = ['PAN Card','Aadhaar Card','Voter ID'];
const slots = ['10:00 AM – 11:00 AM','11:00 AM – 12:00 PM','12:00 PM – 01:00 PM','02:00 PM – 03:00 PM','03:00 PM – 04:00 PM','04:00 PM – 05:00 PM'];

function adminOnly(req,res,next){ if(req.session && req.session.admin===true) return next(); return res.status(401).json({error:'Please sign in as administrator.'}); }
function sameOrigin(req,res,next){
 const origin=req.get('origin');
 if(origin){try{if(new URL(origin).host!==req.get('host'))return res.status(403).json({error:'Invalid request origin.'});}catch{return res.status(403).json({error:'Invalid request origin.'});}}
 next();
}
function validDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s+'T00:00:00Z')) && s >= new Date().toISOString().slice(0,10);}

app.get('/api/health',(req,res)=>res.json({ok:true,service:'Maruti Computers'}));

app.post('/api/appointments',bookingLimiter,sameOrigin,(req,res)=>{
 const {name,mobile,email='',service,requestType,date,slot,contactMode='Phone Call',note=''}=req.body||{};
 if(typeof name!=='string'||name.trim().length<2||name.trim().length>70) return res.status(400).json({error:'Enter a valid name.'});
 if(typeof mobile!=='string'||!/^[0-9]{10}$/.test(mobile)) return res.status(400).json({error:'Enter a valid 10-digit mobile number.'});
 if(email && (typeof email!=='string'||email.length>120||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return res.status(400).json({error:'Enter a valid email address.'});
 if(!services.includes(service)) return res.status(400).json({error:'Choose a valid service.'});
 if(typeof requestType!=='string'||requestType.length>60) return res.status(400).json({error:'Choose a valid request type.'});
 if(!validDate(date)||!slots.includes(slot)) return res.status(400).json({error:'Choose a valid future date and time slot.'});
 if(typeof note!=='string'||note.length>300) return res.status(400).json({error:'Note must be 300 characters or fewer.'});
 const reference='MC-'+new Date().getFullYear()+'-'+crypto.randomBytes(4).toString('hex').toUpperCase();
 db.prepare(`INSERT INTO appointments(reference,name,mobile,email,service,request_type,preferred_date,preferred_slot,contact_mode,note)
 VALUES(@reference,@name,@mobile,@email,@service,@request_type,@preferred_date,@preferred_slot,@contact_mode,@note)`).run({
  reference,name:name.trim(),mobile,email:email.trim(),service,request_type:requestType,
  preferred_date:date,preferred_slot:slot,contact_mode:contactMode,note:note.trim()
 });
 res.status(201).json({ok:true,reference});
});

app.get('/api/track/:reference',(req,res)=>{
 const ref=String(req.params.reference||'').toUpperCase().slice(0,40);
 const row=db.prepare('SELECT reference,service,preferred_date AS date,preferred_slot AS slot,status FROM appointments WHERE reference=?').get(ref);
 if(!row)return res.status(404).json({error:'No matching request found. Please check the reference number.'});
 res.json({appointment:row});
});

app.post('/api/admin/login',loginLimiter,sameOrigin,async(req,res)=>{
 const username=String(req.body?.username||'');
 const password=String(req.body?.password||'');
 const expectedUser=process.env.ADMIN_USERNAME;
 const hash=process.env.ADMIN_PASSWORD_HASH;
 if(!expectedUser||!hash)return res.status(503).json({error:'Admin credentials are not configured. Follow the setup guide.'});
 const userOk=crypto.timingSafeEqual(Buffer.from(username.padEnd(100).slice(0,100)),Buffer.from(expectedUser.padEnd(100).slice(0,100)));
 const passOk=await bcrypt.compare(password,hash);
 if(!userOk||!passOk)return res.status(401).json({error:'Incorrect username or password.'});
 req.session.regenerate(err=>{if(err)return res.status(500).json({error:'Could not start admin session.'});req.session.admin=true;res.json({ok:true});});
});
app.post('/api/admin/logout',adminOnly,(req,res)=>req.session.destroy(()=>res.json({ok:true})));
app.get('/api/admin/me',adminOnly,(req,res)=>res.json({authenticated:true}));
app.get('/api/admin/appointments',adminOnly,(req,res)=>{
 const rows=db.prepare(`SELECT reference,name,mobile,email,service,request_type AS requestType,
 preferred_date AS date,preferred_slot AS slot,status,created_at AS createdAt
 FROM appointments ORDER BY id DESC LIMIT 500`).all();
 res.json({appointments:rows});
});
app.patch('/api/admin/appointments/:reference',adminOnly,sameOrigin,(req,res)=>{
 const status=req.body?.status;
 if(!statuses.includes(status))return res.status(400).json({error:'Invalid status.'});
 const result=db.prepare('UPDATE appointments SET status=? WHERE reference=?').run(status,String(req.params.reference).toUpperCase());
 if(!result.changes)return res.status(404).json({error:'Appointment not found.'});
 res.json({ok:true});
});

app.use('/admin',adminOnly,(req,res)=>res.sendFile(path.join(__dirname,'public','admin.html')));
app.use(express.static(path.join(__dirname,'public')));
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'public','index.html')));

const port=process.env.PORT||3000;
app.listen(port,()=>console.log(`Maruti Computers running on port ${port}`));
