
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

function showError(error) {
  const message = error?.message || String(error);
  alert("সমস্যা: " + message);
}

function withTimeout(promise, milliseconds, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error(message)), milliseconds);
    })
  ]);
}

// Navigation
document.querySelectorAll("nav button").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll("nav button").forEach(b => {
      b.classList.toggle("active", b === button);
    });

    document.querySelectorAll(".page").forEach(page => {
      page.classList.toggle(
        "hidden",
        page.id !== button.dataset.page
      );
    });
  });
});

// Signup
$("signup").addEventListener("click", async () => {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || !password) {
    alert("ইমেইল ও পাসওয়ার্ড লিখুন।");
    return;
  }

  try {
    await createUserWithEmailAndPassword(auth, email, password);
    alert("অ্যাকাউন্ট তৈরি হয়েছে!");
  } catch (error) {
    showError(error);
  }
});

// Login
$("login").addEventListener("click", async () => {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || !password) {
    alert("ইমেইল ও পাসওয়ার্ড লিখুন।");
    return;
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
    alert("Login সফল হয়েছে!");
  } catch (error) {
    showError(error);
  }
});

// Logout
$("logout").addEventListener("click", async () => {
  try {
    await signOut(auth);
    alert("Logout হয়েছে।");
  } catch (error) {
    showError(error);
  }
});

// Auth status and wallet
onAuthStateChanged(auth, async currentUser => {
  user = currentUser;

  $("userBadge").textContent = user ? user.email : "অতিথি";

  $("authStatus").textContent = user
    ? "Login হয়েছে: " + user.email
    : "Login করা নেই";

  if (!user) {
    $("coinBalance").textContent = "0 কয়েন";
    return;
  }

  try {
    await withTimeout(
      setDoc(doc(db, "users", user.uid), {
        email: user.email,
        updatedAt: serverTimestamp()
      }, { merge: true }),
      20000,
      "ব্যবহারকারীর তথ্য Firebase-এ সংরক্ষণ হচ্ছে না।"
    );

    const wallet = await getDoc(doc(db, "users", user.uid));

    $("coinBalance").textContent =
      (wallet.data()?.coins || 0) + " কয়েন";

  } catch (error) {
    $("authStatus").textContent = "Firebase সমস্যা: " + error.message;
  }
});

// Load videos
onSnapshot(
  query(
    collection(db, "videos"),
    orderBy("createdAt", "desc"),
    limit(50)
  ),
  snapshot => {
    $("videos").innerHTML = "";

    if (snapshot.empty) {
      $("videos").textContent = "এখনো কোনো ভিডিও নেই।";
      return;
    }

    snapshot.forEach(item => {
      const data = item.data();

      const card = document.createElement("div");
      card.className = "reel";

      const video = document.createElement("video");
      video.src = data.url;
      video.controls = true;
      video.playsInline = true;

      const caption = document.createElement("p");
      caption.textContent = data.caption || "ভিডিও";

      card.append(video, caption);
      $("videos").append(card);
    });
  },
  error => {
    $("videos").textContent = "ভিডিও সমস্যা: " + error.message;
  }
);

// Upload video
$("uploadBtn").addEventListener("click", async () => {
  if (!user) {
    alert("আগে Login করুন।");
    return;
  }

  const file = $("videoFile").files[0];

  if (!file) {
    alert("ভিডিও নির্বাচন করুন।");
    return;
  }

  if (!file.type.startsWith("video/")) {
    alert("শুধু ভিডিও নির্বাচন করুন।");
    return;
  }

  const button = $("uploadBtn");
  const status = $("uploadStatus");

  button.disabled = true;

  try {
    status.textContent = "Cloudinary-তে আপলোড হচ্ছে...";

    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", "ml_default");

    const response = await fetch(
      "https://api.cloudinary.com/v1_1/rmag1w4t/video/upload",
      {
        method: "POST",
        body: formData
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.error?.message || "Cloudinary আপলোড ব্যর্থ হয়েছে।"
      );
    }

    if (!result.secure_url) {
      throw new Error("Cloudinary ভিডিও URL পাওয়া যায়নি।");
    }

    status.textContent = "Firebase-এ সংরক্ষণ হচ্ছে...";

    const savedDoc = await withTimeout(
      addDoc(collection(db, "videos"), {
        uid: user.uid,
        email: user.email,
        url: result.secure_url,
        caption: $("caption").value.trim(),
        createdAt: serverTimestamp(),
        visibility: "public"
      }),
      20000,
      "Firebase ২০ সেকেন্ডেও উত্তর দেয়নি। ইন্টারনেট বা Firestore সংযোগ পরীক্ষা করুন।"
    );

    status.textContent = "ভিডিও প্রকাশ হয়েছে! Document: " + savedDoc.id;

    $("videoFile").value = "";
    $("caption").value = "";

  } catch (error) {
    status.textContent = "আপলোড সমস্যা: " + error.message;
    showError(error);

  } finally {
    button.disabled = false;
  }
});

// Send message
$("sendMessage").addEventListener("click", async () => {
  if (!user) {
    alert("আগে Login করুন।");
    return;
  }

  const to = $("chatTo").value.trim();
  const message = $("messageText").value.trim();

  if (!to || !message) {
    alert("ইমেইল ও মেসেজ লিখুন।");
    return;
  }

  try {
    await addDoc(collection(db, "messages"), {
      fromUid: user.uid,
      fromEmail: user.email,
      toEmail: to,
      body: message,
      createdAt: serverTimestamp()
    });

    $("messageText").value = "";
    alert("মেসেজ পাঠানো হয়েছে!");

  } catch (error) {
    showError(error);
  }
});
