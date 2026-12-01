
// মোরশেদ পরানপুর ভিডিও — One-to-One Voice Call
// Firebase compat SDK must load before this file.

(() => {
  const db = firebase.firestore();
  const auth = firebase.auth();

  let peer = null;
  let currentCallId = null;
  let localStream = null;
  let unsubscribeCall = null;
  let unsubscribeCandidates = null;
  let muted = false;

  const el = id => document.getElementById(id);
  const status = message => {
    if (el("callStatus")) el("callStatus").textContent = message;
  };

  function makePeer() {
    peer = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
      ]
    });

    peer.ontrack = event => {
      const audio = el("remoteAudio");
      if (audio) {
        audio.srcObject = event.streams[0];
        audio.play().catch(() => {});
      }
    };

    peer.onconnectionstatechange = () => {
      if (peer && peer.connectionState === "connected") {
        status("ভয়েস কল সংযুক্ত হয়েছে");
      }
      if (peer && ["failed", "disconnected"].includes(peer.connectionState)) {
        status("সংযোগে সমস্যা হচ্ছে। আবার চেষ্টা করুন।");
      }
    };

    return peer;
  }

  async function getMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("মাইক্রোফোন ব্যবহারের জন্য HTTPS সাইট খুলুন।");
    }
    return navigator.mediaDevices.getUserMedia({ audio: true });
  }

  function listenForIce(callId, collectionName) {
    const callRef = db.collection("calls").doc(callId);
    const candidatesRef = callRef.collection(collectionName);

    unsubscribeCandidates = candidatesRef.onSnapshot(snapshot => {
      snapshot.docChanges().forEach(async change => {
        if (change.type !== "added" || !peer) return;
        try {
          await peer.addIceCandidate(
            new RTCIceCandidate(change.doc.data())
          );
        } catch (error) {
          console.error("ICE candidate:", error);
        }
      });
    });
  }

  async function startCall() {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("আগে লগইন করুন।");

      const email = (el("callEmail")?.value || "").trim().toLowerCase();
      if (!email) throw new Error("যাকে কল করবেন তার ইমেইল লিখুন।");
      if (email === user.email.toLowerCase()) {
        throw new Error("নিজেকে কল করা যাবে না।");
      }

      status("ব্যবহারকারী খোঁজা হচ্ছে...");
      const users = await db.collection("users")
        .where("email", "==", email).limit(1).get();

      if (users.empty) throw new Error("এই ইমেইলের ব্যবহারকারী পাওয়া যায়নি।");

      const calleeId = users.docs[0].id;
      localStream = await getMicrophone();
      makePeer();

      localStream.getTracks().forEach(track => {
        peer.addTrack(track, localStream);
      });

      const callRef = db.collection("calls").doc();
      currentCallId = callRef.id;

      peer.onicecandidate = event => {
        if (event.candidate) {
          callRef.collection("callerCandidates").add(
            event.candidate.toJSON()
          ).catch(console.error);
        }
      };

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);

      await callRef.set({
        callerId: user.uid,
        callerEmail: user.email,
        calleeId,
        offer: { type: offer.type, sdp: offer.sdp },
        status: "ringing",
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      status("কল করা হচ্ছে... অপর পক্ষের উত্তর অপেক্ষা করুন।");
      listenForIce(currentCallId, "calleeCandidates");

      unsubscribeCall = callRef.onSnapshot(async snapshot => {
        const data = snapshot.data();
        if (!data) return;

        if (data.answer && peer && !peer.currentRemoteDescription) {
          await peer.setRemoteDescription(
            new RTCSessionDescription(data.answer)
          );
        }

        if (data.status === "rejected") {
          status("কল রিজেক্ট করা হয়েছে।");
          cleanup(false);
        } else if (data.status === "ended") {
          status("কল শেষ হয়েছে।");
          cleanup(false);
        }
      });

      if (el("activeCallControls")) el("activeCallControls").hidden = false;
    } catch (error) {
      status("সমস্যা: " + error.message);
      console.error(error);
      cleanup(false);
    }
  }

  async function watchIncoming() {
    auth.onAuthStateChanged(user => {
      if (!user) return;

      db.collection("calls")
        .where("calleeId", "==", user.uid)
        .where("status", "==", "ringing")
        .onSnapshot(snapshot => {
          snapshot.docChanges().forEach(change => {
            if (change.type !== "added") return;
            const data = change.doc.data();
            currentCallId = change.doc.id;

            if (el("incomingCall")) el("incomingCall").hidden = false;
            if (el("incomingCallText")) {
              el("incomingCallText").textContent =
                "📞 " + (data.callerEmail || "একজন ব্যবহারকারী") + " আপনাকে কল করছেন";
            }
            status("ইনকামিং কল এসেছে।");
          });
        }, error => {
          console.error("Incoming call listener:", error);
          status("ইনকামিং কল দেখাতে সমস্যা: " + error.message);
        });
    });
  }

  async function acceptCall() {
    try {
      const user = auth.currentUser;
      if (!user || !currentCallId) throw new Error("কোনো ইনকামিং কল নেই।");

      const callRef = db.collection("calls").doc(currentCallId);
      const snapshot = await callRef.get();
      const data = snapshot.data();

      if (!data || data.calleeId !== user.uid || data.status !== "ringing") {
        throw new Error("কলটি আর পাওয়া যাচ্ছে না।");
      }

      localStream = await getMicrophone();
      makePeer();

      localStream.getTracks().forEach(track => {
        peer.addTrack(track, localStream);
      });

      peer.onicecandidate = event => {
        if (event.candidate) {
          callRef.collection("calleeCandidates").add(
            event.candidate.toJSON()
          ).catch(console.error);
        }
      };

      await peer.setRemoteDescription(
        new RTCSessionDescription(data.offer)
      );

      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);

      await callRef.update({
        answer: { type: answer.type, sdp: answer.sdp },
        status: "accepted"
      });

      listenForIce(currentCallId, "callerCandidates");
      if (el("incomingCall")) el("incomingCall").hidden = true;
      if (el("activeCallControls")) el("activeCallControls").hidden = false;
      status("কল সংযুক্ত হচ্ছে...");
    } catch (error) {
      status("সমস্যা: " + error.message);
      console.error(error);
      cleanup(false);
    }
  }

  async function rejectCall() {
    if (!currentCallId) return;
    await db.collection("calls").doc(currentCallId).update({
      status: "rejected"
    }).catch(console.error);
    status("কল রিজেক্ট করা হয়েছে।");
    if (el("incomingCall")) el("incomingCall").hidden = true;
    cleanup(false);
  }

  async function endCall() {
    if (currentCallId) {
      await db.collection("calls").doc(currentCallId).update({
        status: "ended"
      }).catch(console.error);
    }
    status("কল শেষ হয়েছে।");
    cleanup(true);
  }

  function cleanup(clearCallId = true) {
    if (unsubscribeCall) unsubscribeCall();
    if (unsubscribeCandidates) unsubscribeCandidates();
    unsubscribeCall = null;
    unsubscribeCandidates = null;

    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
    }
    localStream = null;

    if (peer) peer.close();
    peer = null;

    const audio = el("remoteAudio");
    if (audio) audio.srcObject = null;

    if (el("activeCallControls")) el("activeCallControls").hidden = true;
    if (el("incomingCall")) el("incomingCall").hidden = true;

    if (clearCallId) currentCallId = null;
    muted = false;
  }

  function toggleMute() {
    if (!localStream) return;
    muted = !muted;
    localStream.getAudioTracks().forEach(track => {
      track.enabled = !muted;
    });
    if (el("muteCallBtn")) {
      el("muteCallBtn").textContent =
        muted ? "🎙️ মাইক চালু" : "🎙️ মাইক বন্ধ";
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    el("startCallBtn")?.addEventListener("click", startCall);
    el("acceptCallBtn")?.addEventListener("click", acceptCall);
    el("rejectCallBtn")?.addEventListener("click", rejectCall);
    el("endCallBtn")?.addEventListener("click", endCall);
    el("muteCallBtn")?.addEventListener("click", toggleMute);
    watchIncoming();
  });
})();
