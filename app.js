import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, addDoc, query, orderBy, onSnapshot, serverTimestamp, doc, setDoc, getDoc, where, limit } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getStorage, ref, uploadBytesResumable, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

const $=id=>document.getElementById(id);
let app,auth,db,storage,user=null;
const configured=!firebaseConfig.apiKey.startsWith("PASTE_")&&!firebaseConfig.projectId.startsWith("YOUR_");
if(configured){app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);storage=getStorage(app);}
else {$("authStatus").textContent="প্রথমে public/firebase-config.js ফাইলে Firebase config বসান।";}

document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>{
 document.querySelectorAll("nav button").forEach(x=>x.classList.toggle("active",x===b));
 document.querySelectorAll(".page").forEach(x=>x.classList.toggle("hidden",x.id!==b.dataset.page));
});
function requireUser(){if(!user){alert("আগে অ্যাকাউন্ট খুলে Login করুন।");return false;}return true;}
if(configured){
 onAuthStateChanged(auth,async u=>{
  user=u;$("userBadge").textContent=u?(u.email||"ব্যবহারকারী"):"অতিথি";
  $("authStatus").textContent=u?"লগইন হয়েছে: "+u.email:"লগইন করা নেই";
  if(u){await setDoc(doc(db,"users",u.uid),{email:u.email,updatedAt:serverTimestamp()},{merge:true});loadWallet();}else{$("coinBalance").textContent="0 কয়েন";}
 });
 $("signup").onclick=async()=>{try{const c=await createUserWithEmailAndPassword(auth,$("email").value,$("password").value);await setDoc(doc(db,"users",c.user.uid),{email:c.user.email,coins:0,createdAt:serverTimestamp()});}catch(e){alert(e.message)}};
 $("login").onclick=async()=>{try{await signInWithEmailAndPassword(auth,$("email").value,$("password").value)}catch(e){alert(e.message)}};
 $("logout").onclick=()=>signOut(auth);
 onSnapshot(query(collection(db,"videos"),orderBy("createdAt","desc"),limit(50)),snap=>{
  $("videos").innerHTML="";snap.forEach(d=>{const v=d.data();const el=document.createElement("article");el.className="reel";
   const video=document.createElement("video");video.src=v.url;video.controls=true;video.playsInline=true;video.preload="metadata";
   const p=document.createElement("p");p.textContent=v.caption||"ভিডিও";const small=document.createElement("div");small.className="small";small.textContent="প্রকাশক: "+(v.email||"ব্যবহারকারী");
   el.append(video,p,small);$("videos").append(el);
  });if(!snap.size)$("videos").innerHTML='<div class="panel">এখনো কোনো ভিডিও নেই। প্রথম ভিডিওটি আপনিই দিন!</div>';
 });
 $("uploadBtn").onclick=async()=>{
  if(!requireUser())return;
  const file=$("videoFile").files[0];
  if(!file)return alert("ভিডিও নির্বাচন করুন।");
  if(!file.type.startsWith("video/"))return alert("শুধু ভিডিও দিন।");

  const status=$("uploadStatus");
  const btn=$("uploadBtn");
  btn.disabled=true;
  status.textContent="ভিডিও আপলোড হচ্ছে...";

  try{
    const data=new FormData();
    data.append("file",file);
    data.append("upload_preset","ml_default");

    const res=await fetch(
      "https://api.cloudinary.com/v1_1/p6ubzacd/video/upload",
      {method:"POST",body:data}
    );
    const json=await res.json();
    if(!res.ok)throw new Error(json.error?.message||"Upload failed");

    await addDoc(collection(db,"videos"),{
      uid:user.uid,
      email:user.email,
      url:json.secure_url,
      caption:$("caption").value,
      createdAt:serverTimestamp(),
      visibility:"public"
    });

    status.textContent="ভিডিও প্রকাশ হয়েছে!";
    $("videoFile").value="";
    $("caption").value="";
  }catch(e){
    status.textContent="সমস্যা: "+e.message;
  }finally{
    btn.disabled=false;
  }
};
  if(!requireUser())return;const file=$("videoFile").files[0];if(!file)return alert("একটি ভিডিও নির্বাচন করুন।");
  if(!file.type.startsWith("video/"))return alert("শুধু ভিডিও ফাইল দিন।");
  if(file.size>200*1024*1024)return alert("সর্বোচ্চ ২০০ MB ফাইল দিন।");
  const path=`videos/${user.uid}/${Date.now()}_${file.name.replace(/[^\w.-]/g,"_")}`;
  const task=uploadBytesResumable(ref(storage,path),file);
  task.on("state_changed",s=>$("uploadStatus").textContent=`আপলোড ${Math.round(s.bytesTransferred/s.totalBytes*100)}%`,
  e=>$("uploadStatus").textContent=e.message,async()=>{try{const url=await getDownloadURL(task.snapshot.ref);await addDoc(collection(db,"videos"),{uid:user.uid,email:user.email,url,path,caption:$("caption").value,createdAt:serverTimestamp(),visibility:"public"});$("uploadStatus").textContent="ভিডিও প্রকাশ হয়েছে!";$("videoFile").value="";$("caption").value="";}catch(e){alert(e.message)}});
 };
 $("sendMessage").onclick=async()=>{
  if(!requireUser())return;const to=$("chatTo").value.trim(),body=$("messageText").value.trim();if(!to||!body)return alert("প্রাপক ও মেসেজ লিখুন।");
  try{await addDoc(collection(db,"messages"),{fromUid:user.uid,fromEmail:user.email,toEmail:to,body,createdAt:serverTimestamp()});$("messageText").value="";alert("মেসেজ পাঠানো হয়েছে");}catch(e){alert(e.message)}
 };
}
async function loadWallet(){
 if(!user)return;const snap=await getDoc(doc(db,"users",user.uid));$("coinBalance").textContent=(snap.data()?.coins||0)+" কয়েন";
 $("coinHistory").textContent="কয়েনের লেনদেন সার্ভার-অনুমোদিত হলেই এখানে দেখানো হবে।";
}
