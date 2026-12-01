
import { firebaseConfig } from "./firebase-config.js";

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  initializeFirestore,
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  doc,
  setDoc,
  getDoc,
  limit
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const $ = id => document.getElementById(id);

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = initializeFirestore(app, {
  experimentalForceLongPolling: true
});

let user = null;

function showError(message) {
  alert("সমস্যা: " + message);
}

onAuthStateChanged(auth, async u => {
  user = u;

  $("userBadge").textContent = u ? u.email : "অতিথি";
  $("authStatus").textContent = u
    ? "Login হয়েছে: " + u.email
    : "Login করা নেই";

  if (u) {
    try {
      await setDoc(doc(db, "users", u.uid), {
        email: u.email,
        updatedAt: serverTimestamp()
      }, { merge: true });

      loadWallet();
    } catch (e) {
      $("authStatus").textContent = e.message;
    }
  } else {
    $("coinBalance").textContent = "0 কয়েন";
  }
});

$("signup").onclick = async () => {
  try {
    await createUserWithEmailAndPassword(
      auth,
      $("email").value.trim(),
      $("password").value
    );
    alert("নতুন অ্যাকাউন্ট তৈরি হয়েছে!");
  } catch (e) {
    showError(e.message);
  }
};

$("login").onclick = async () => {
  try {
    await signInWithEmailAndPassword(
      auth,
      $("email").value.trim(),
      $("password").value
    );
    alert("Login সফল হয়েছে!");
  } catch (e) {
    showError(e.message);
  }
};

$("logout").onclick = async () => {
  try {
    await signOut(auth);
    alert("Logout হয়েছে।");
  } catch (e) {
    showError(e.message);
  }
};

document.querySelectorAll("nav button").forEach(b => {
  b.onclick = () => {
    document.querySelectorAll("nav button").forEach(x =>
      x.classList.toggle("active", x === b)
    );

    document.querySelectorAll(".page").forEach(x =>
      x.classList.toggle("hidden", x.id !== b.dataset.page)
    );
  };
});

onSnapshot(
  query(
    collection(db, "videos"),
    orderBy("createdAt", "desc"),
    limit(50)
  ),
  snap => {
    $("videos").innerHTML = "";

    snap.forEach(d => {
      const v = d.data();

      const el = document.createElement("article");
      el.className = "reel";

      const video = document.createElement("video");
      video.src = v.url;
      video.controls = true;
      video.playsInline = true;

      const p = document.createElement("p");
      p.textContent = v.caption || "ভিডিও";

      el.append(video, p);
      $("videos").append(el);
    });

    if (!snap.size) {
      $("videos").textContent = "এখনো কোনো ভিডিও নেই।";
    }
  },
  e => console.error("Feed error:", e)
);

$("uploadBtn").onclick = async () => {
  if (!user) {
    alert("আগে Login করুন।");
    return;
  }

  const file = $("videoFile").files[0];

  if (!file) {
    alert("আগে ভিডিও নির্বাচন করুন।");
    return;
  }

  if (!file.type.startsWith("video/")) {
    alert("শুধু ভিডিও নির্বাচন করুন।");
    return;
  }

  const btn = $("uploadBtn");
  const status = $("uploadStatus");

  btn.disabled = true;
  status.textContent = "ভিডিও Cloudinary-তে আপলোড হচ্ছে...";

  try {
    const data = new FormData();
    data.append("file", file);
    data.append("upload_preset", "ml_default");

    const res = await fetch(
      "https://api.cloudinary.com/v1_1/rmag1w4t/video/upload",
      {
        method: "POST",
        body: data
      }
    );

    const json = await res.json();

    if (!res.ok) {
      throw new Error(json.error?.message || "Cloudinary upload failed");
    }

    status.textContent = "Cloudinary সফল! Firebase-এ সংরক্ষণ হচ্ছে...";

  status.textContent = "Firebase-এ পাঠানো হচ্ছে...";status.textContent = "Firebase-এ পাঠানো হচ্ছে...";

await addDoc(collection(db, "videos"), {
  uid: user.uid,
  email: user.email,
  url: json.secure_url,
  caption: $("caption").value.trim(),
  createdAt: serverTimestamp(),
  visibility: "public"
});

status.textContent = "Firebase-এ পাঠানো শেষ!";
      uid: user.uid,
      email: user.email,
      url: json.secure_url,
      caption: $("caption").value.trim(),
      createdAt: serverTimestamp(),
      visibility: "public"
    });

    status.textContent = "ভিডিও প্রকাশ হয়েছে!";
    $("videoFile").value = "";
    $("caption").value = "";

  } catch (e) {
    status.textContent = "সমস্যা: " + e.message;
    showError(e.message);
  } finally {
    btn.disabled = false;
  }
};

$("sendMessage").onclick = async () => {
  if (!user) {
    alert("আগে Login করুন।");
    return;
  }

  const to = $("chatTo").value.trim();
  const body = $("messageText").value.trim();

  if (!to || !body) {
    alert("প্রাপক ও মেসেজ লিখুন।");
    return;
  }

  try {
    await addDoc(collection(db, "messages"), {
      fromUid: user.uid,
      fromEmail: user.email,
      toEmail: to,
      body,
      createdAt: serverTimestamp()
    });

    $("messageText").value = "";
    alert("মেসেজ পাঠানো হয়েছে।");

  } catch (e) {
    showError(e.message);
  }
};

async function loadWallet() {
  if (!user) return;

  try {
    const snap = await getDoc(doc(db, "users", user.uid));

    $("coinBalance").textContent =
      (snap.data()?.coins || 0) + " কয়েন";

  } catch (e) {
    console.error(e);
  }
}
