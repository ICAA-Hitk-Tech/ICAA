/* eslint-disable @typescript-eslint/no-require-imports -- plain CommonJS script */
// Realistic test data, tagged by _id prefix 00ee5eed / volunteer prefix test-vol.
//   node scripts/test-data.cjs . up     (re)add it
//   node scripts/test-data.cjs . down   remove all of it
const fs=require("fs"),path=require("path");const root=path.resolve(process.argv[2]||path.join(__dirname,".."));const {MongoClient,ObjectId}=require(path.join(root,"node_modules","mongodb"));
const env=Object.fromEntries(fs.readFileSync(path.join(root,".env"),"utf8").split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf("=");return [l.slice(0,i),l.slice(i+1).replace(/^["']|["']$/g,"")]}));
const FIRST=["Aarav","Diya","Kabir","Meera","Rohan","Ananya","Vikram","Isha","Arjun","Sneha","Karan","Pooja","Nikhil","Riya","Sameer","Tanvi","Aditya","Neha","Siddharth","Kavya"];
const LAST=["Sen","Banerjee","Mukherjee","Iyer","Kapoor","Das","Chatterjee","Menon","Gupta","Bose","Reddy","Nair","Ghoshal","Pillai","Roy"];
const CATS=["GPC","GPC","GPC","AUT","AUT","KNS","VLT","ORG"]; // general participants most common
const PRE="00ee5eed", TAG=new RegExp("^"+PRE);
const id=(n)=>PRE+String(n).padStart(24,"0");
const VOLS=["test-vol-anita","test-vol-bikram","test-vol-chandni","test-vol-dev","test-vol-esha","test-vol-farhan","test-vol-gita","test-vol-hari","test-vol-ira","test-vol-jay"];
const rnd=(()=>{let x=42;return()=>(x=(x*1103515245+12345)%2147483648)/2147483648})();
(async()=>{const c=new MongoClient(env.MONGODB_URI);await c.connect();const d=c.db(env.MONGODB_DB);
 const userIds=async()=>(await d.collection("users").find({_id:TAG},{projection:{_id:1}}).toArray()).map(u=>u._id);
 // always clear previous test data first
 const ids=await userIds();
 const r=[await d.collection("users").deleteMany({_id:TAG}),await d.collection("meal_claims").deleteMany({userId:{$in:ids}}),await d.collection("scan_log").deleteMany({$or:[{userId:{$in:ids}},{volunteer:/^(test-vol|zz-)/}]}),await d.collection("meal_blocks").deleteMany({userId:{$in:ids}}),await d.collection("volunteers").deleteMany({_id:TAG})];
 console.log("removed users/claims/logs/blocks/volunteers:",r.map(x=>x.deletedCount).join(" / "));
 if(process.argv[3]==="up"){
  const all=["D1_LUNCH","D2_LUNCH","D2_DINNER","D3_LUNCH"];
  const users=Array.from({length:300},(_,i)=>{const cat=CATS[i%CATS.length];const pids=[`ICAA27_${cat}_${600+i}`];if(i%23===0)pids.push(`ICAA27_ORG_${900+(i%99)}`);
   // ~1 in 12 skips the banquet, ~1 in 25 skips Day 3
   const slots=all.filter(s=>!(s==="D2_DINNER"&&i%12===5)&&!(s==="D3_LUNCH"&&i%25===7));
   return {_id:id(i+1),name:`${FIRST[i%20]} ${LAST[Math.floor(i/20)]}`,PIDs:pids,foodSlots:slots,createdAt:new Date()}});
  await d.collection("users").insertMany(users);
  await d.collection("volunteers").insertMany(VOLS.map((n,i)=>({_id:id(9000+i),name:n,active:false,passwordHash:"!test-account-cannot-log-in",role:"volunteer"})));
  // Day 1 lunch: yesterday 12:30-14:30 IST, 270 of 300 served. Day 2 lunch: today, 140 served so far.
  const ist=(daysAgo,h,m)=>{const t=new Date();t.setUTCHours(h-5,m-30,0,0);t.setUTCDate(t.getUTCDate()-daysAgo);return t};
  const claims=[],logs=[];
  const serve=(slot,list,start)=>list.forEach((u,i)=>{const t=new Date(start.getTime()+i*26_000+Math.floor(rnd()*15_000));const vol=VOLS[i%4];claims.push({_id:new ObjectId(),userId:u._id,slot,claimedAt:t,claimedBy:vol});logs.push({_id:new ObjectId(),claimedAt:t,volunteer:vol,slot,status:"OK",userId:u._id});
   if(i%11===3)logs.push({_id:new ObjectId(),claimedAt:new Date(t.getTime()+40_000),volunteer:VOLS[(i+1)%4],slot,status:"ALREADY_CLAIMED",userId:u._id});});
  serve("D1_LUNCH",users.slice(0,270),ist(1,12,30));
  const blocked=[users[5],users[44],users[131]];
  serve("D2_LUNCH",users.filter(u=>!blocked.includes(u)).slice(0,140),ist(0,12,45));
  // a few refused scans
  const t2=ist(0,13,40);
  blocked.forEach((u,i)=>logs.push({_id:new ObjectId(),claimedAt:new Date(t2.getTime()+i*90_000),volunteer:VOLS[i],slot:"D2_LUNCH",status:"BLOCKED",userId:u._id}));
  users.filter(u=>!u.foodSlots.includes("D2_DINNER")).slice(0,4).forEach((u,i)=>logs.push({_id:new ObjectId(),claimedAt:new Date(t2.getTime()+(i+5)*70_000),volunteer:VOLS[i],slot:"D2_DINNER",status:"WRONG_TIME",userId:u._id}));
  await d.collection("meal_claims").insertMany(claims);
  await d.collection("scan_log").insertMany(logs);
  await d.collection("meal_blocks").insertMany(blocked.map(u=>({_id:`D2_LUNCH:${u._id}`,userId:u._id,slot:"D2_LUNCH",blockedAt:new Date()})));
  console.log(`added 300 participants, ${VOLS.length} volunteers (disabled), ${claims.length} meals served, ${logs.length} scan logs, ${blocked.length} switched off for D2 lunch`);
 }
 for(const n of ["users","volunteers","meal_claims","scan_log","meal_blocks"])console.log(" ",n,await d.collection(n).countDocuments());
 await c.close()})();
