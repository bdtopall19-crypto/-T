
// ===================================
// MD MORSHED VIDEO V2
// Firebase + Cloudinary
// ===================================

const firebaseConfig = {
  apiKey: "AIzaSyDp7djf_SFsF73pZpbrddvq7FF-0ucT1Ps",
  authDomain: "md-morshed-video.firebaseapp.com",
  projectId: "md-morshed-video",
  storageBucket: "md-morshed-video.firebasestorage.app",
  messagingSenderId: "580588752961",
  appId: "1:580588752961:web:636ed6279a3c17c51536c0",
  measurementId: "G-17K5918DKT"
};

// Cloudinary settings
const CLOUD_NAME = "p6ubzacd";
const UPLOAD_PRESET = "rmag1w4t";

// Firebase initialize
firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();

// HTML elements
const $ = id => document.getElementById(id);

const authSection = $("authSection");
const appSection = $("appSection");
const authMessage = $("authMessage");
const uploadMessage = $("uploadMessage");
const videoFeed = $("videoFeed");

let currentUser = null;
let unsubscribeVideos = null;

// ===================================
// Signup
// ===================================

$("signupBtn").addEventListener("click", async () => {
  const name = $("name").value.trim();
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!name || !email || !password) {
    authMessage.textContent = "সব তথ্য পূরণ করুন";
    return;
  }

  if (password.length < 6) {
    authMessage.textContent = "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে";
    return;
  }

  try {
    authMessage.textContent = "অ্যাকাউন্ট তৈরি হচ্ছে...";

    const result = await auth.createUserWithEmailAndPassword(
      email, password
    );

    await result.user.updateProfile({
      displayName: name
    });

    await db.collection("users").doc(result.user.uid).set({
      name,
      email,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    authMessage.textContent = "অ্যাকাউন্ট তৈরি হয়েছে!";

  } catch (error) {
    authMessage.textContent = error.message;
  }
});

// ===================================
// Login
// ===================================

$("loginBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || !password) {
    authMessage.textContent = "ইমেইল ও পাসওয়ার্ড দিন";
    return;
  }

  try {
    authMessage.textContent = "Login হচ্ছে...";

    await auth.signInWithEmailAndPassword(email, password);

  } catch (error) {
    authMessage.textContent = error.message;
  }
});

// ===================================
// Authentication State
// ===================================

auth.onAuthStateChanged(async user => {
  currentUser = user;

  if (user) {
    authSection.hidden = true;
    appSection.hidden = false;

    $("welcome").textContent =
      "স্বাগতম, " + (user.displayName || user.email);

    loadVideos();

  } else {
    authSection.hidden = false;
    appSection.hidden = true;

    videoFeed.replaceChildren();

    if (unsubscribeVideos) {
      unsubscribeVideos();
      unsubscribeVideos = null;
    }
  }
});

// ===================================
// Logout
// ===================================

$("logoutBtn").addEventListener("click", async () => {
  await auth.signOut();
});

// ===================================
// Video Upload
// ===================================

$("uploadBtn").addEventListener("click", async () => {
  if (!currentUser) {
    uploadMessage.textContent = "আগে Login করুন";
    return;
  }

  const file = $("videoFile").files[0];
  const title = $("videoTitle").value.trim();
  const description = $("videoDescription").value.trim();

  if (!file) {
    uploadMessage.textContent = "ভিডিও নির্বাচন করুন";
    return;
  }

  if (!title) {
    uploadMessage.textContent = "ভিডিওর নাম লিখুন";
    return;
  }

  if (!file.type.startsWith("video/")) {
    uploadMessage.textContent = "শুধু ভিডিও ফাইল নির্বাচন করুন";
    return;
  }

  const maxSize = 100 * 1024 * 1024;

  if (file.size > maxSize) {
    uploadMessage.textContent = "ভিডিও সর্বোচ্চ 100 MB হতে পারবে";
    return;
  }

  const uploadButton = $("uploadBtn");
  const progress = $("progress");

  uploadButton.disabled = true;
  progress.value = 0;

  try {
    uploadMessage.textContent = "Cloudinary-তে আপলোড হচ্ছে...";

    const videoUrl = await uploadToCloudinary(file, percent => {
      progress.value = percent;
      uploadMessage.textContent =
        "ভিডিও আপলোড হচ্ছে... " + percent + "%";
    });

    uploadMessage.textContent =
      "Cloudinary সফল! Firebase-এ সংরক্ষণ হচ্ছে...";

    await db.collection("videos").add({
      title,
      description,
      videoUrl,
      userId: currentUser.uid,
      userName: currentUser.displayName || currentUser.email,
      userEmail: currentUser.email,
      likes: [],
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });

    uploadMessage.textContent = "ভিডিও সফলভাবে প্রকাশ হয়েছে!";

    $("videoTitle").value = "";
    $("videoDescription").value = "";
    $("videoFile").value = "";
    progress.value = 100;

  } catch (error) {
    console.error(error);
    uploadMessage.textContent = "সমস্যা: " + error.message;

  } finally {
    uploadButton.disabled = false;
  }
});

// ===================================
// Cloudinary Upload with Progress
// ===================================

function uploadToCloudinary(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    const url =
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/video/upload`;

    const formData = new FormData();

    formData.append("file", file);
    formData.append("upload_preset", UPLOAD_PRESET);

    xhr.open("POST", url);

    xhr.upload.onprogress = event => {
      if (event.lengthComputable) {
        const percent = Math.round(
          (event.loaded / event.total) * 100
        );
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      let data;

      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error("Cloudinary response পাওয়া যায়নি"));
        return;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (data.secure_url) {
          resolve(data.secure_url);
        } else {
          reject(new Error("ভিডিও URL পাওয়া যায়নি"));
        }
      } else {
        reject(new Error(
          data.error?.message || "Cloudinary upload failed"
        ));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error"));
    };

    xhr.send(formData);
  });
}

// ===================================
// Load Video Feed
// ===================================

function loadVideos() {
  if (unsubscribeVideos) {
    unsubscribeVideos();
  }

  unsubscribeVideos = db.collection("videos")
    .orderBy("createdAt", "desc")
    .onSnapshot(snapshot => {
      videoFeed.replaceChildren();

      if (snapshot.empty) {
        const message = document.createElement("p");
        message.textContent = "এখনো কোনো ভিডিও নেই";
        videoFeed.appendChild(message);
        return;
      }

      snapshot.forEach(doc => {
        renderVideo(doc.id, doc.data());
      });

    }, error => {
      console.error(error);

      videoFeed.textContent =
        "ভিডিও লোড করা যায়নি: " + error.message;
    });
}

// ===================================
// Render Video Card
// ===================================

function renderVideo(id, data) {
  const card = document.createElement("article");
  card.className = "video-card";

  const title = document.createElement("h3");
  title.textContent = data.title || "Untitled";

  const video = document.createElement("video");
  video.src = data.videoUrl;
  video.controls = true;
  video.playsInline = true;
  video.preload = "metadata";

  const description = document.createElement("p");
  description.textContent = data.description || "";

  const author = document.createElement("p");
  author.textContent = "👤 " + (data.userName || "User");

  const likes = Array.isArray(data.likes) ? data.likes : [];

  const actionArea = document.createElement("div");
  actionArea.className = "video-actions";

  const likeButton = document.createElement("button");
  likeButton.textContent =
    (likes.includes(currentUser.uid) ? "❤️ " : "🤍 ") +
    likes.length + " Like";

  likeButton.addEventListener("click", async () => {
    likeButton.disabled = true;

    try {
      const ref = db.collection("videos").doc(id);

      await db.runTransaction(async transaction => {
        const doc = await transaction.get(ref);

        if (!doc.exists) return;

        const currentLikes = doc.data().likes || [];

        if (currentLikes.includes(currentUser.uid)) {
          transaction.update(ref, {
            likes: firebase.firestore.FieldValue.arrayRemove(
              currentUser.uid
            )
          });
        } else {
          transaction.update(ref, {
            likes: firebase.firestore.FieldValue.arrayUnion(
              currentUser.uid
            )
          });
        }
      });

    } catch (error) {
      alert("Like সমস্যা: " + error.message);
    } finally {
      likeButton.disabled = false;
    }
  });

  actionArea.appendChild(likeButton);

  if (data.userId === currentUser.uid) {
    const deleteButton = document.createElement("button");
    deleteButton.textContent = "🗑 Delete";
    deleteButton.className = "secondary";

    deleteButton.addEventListener("click", async () => {
      if (!confirm("এই ভিডিও ডিলিট করতে চান?")) return;

      try {
        await db.collection("videos").doc(id).delete();
      } catch (error) {
        alert("Delete সমস্যা: " + error.message);
      }
    });

    actionArea.appendChild(deleteButton);
  }

  const commentSection = document.createElement("div");
  commentSection.innerHTML = "<h4>কমেন্ট</h4>";

  const commentInput = document.createElement("input");
  commentInput.placeholder = "আপনার কমেন্ট লিখুন";

  const commentButton = document.createElement("button");
  commentButton.textContent = "কমেন্ট পাঠান";

  const commentsList = document.createElement("div");

  commentButton.addEventListener("click", async () => {
    const message = commentInput.value.trim();

    if (!message) return;

    commentButton.disabled = true;

    try {
      await db.collection("videos")
        .doc(id)
        .collection("comments")
        .add({
          text: message,
          userId: currentUser.uid,
          userName: currentUser.displayName || currentUser.email,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });

      commentInput.value = "";

    } catch (error) {
      alert("কমেন্ট সমস্যা: " + error.message);
    } finally {
      commentButton.disabled = false;
    }
  });

  db.collection("videos")
    .doc(id)
    .collection("comments")
    .orderBy("createdAt", "asc")
    .limit(100)
    .onSnapshot(snapshot => {
      commentsList.replaceChildren();

      snapshot.forEach(commentDoc => {
        const item = document.createElement("div");
        item.className = "comment";

        const comment = commentDoc.data();

        const author = document.createElement("strong");
        author.textContent = (comment.userName || "User") + ": ";

        const text = document.createElement("span");
        text.textContent = comment.text || "";

        item.append(author, text);
        commentsList.appendChild(item);
      });
    });

  commentSection.append(
    commentInput,
    commentButton,
    commentsList
  );

  card.append(
    title,
    video,
    author,
    description,
    actionArea,
    commentSection
  );

  videoFeed.appendChild(card);
}
