// ===== Firebase কনফিগ ও ইনিশিয়ালাইজেশন =====
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, collection, addDoc, doc, setDoc,
         onSnapshot, query, orderBy, serverTimestamp, where }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getAuth, signInAnonymously }
  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCjvdKPaztlzpw8Z_TFgZvfLUEo43ebd3o",
  authDomain: "manager-employee-chat.firebaseapp.com",
  projectId: "manager-employee-chat",
  storageBucket: "manager-employee-chat.firebasestorage.app",
  messagingSenderId: "294035792046",
  appId: "1:294035792046:web:6e7d9ad6fea81f5c424d3f",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// ===== UI Elements =====
const chatListEl = document.getElementById("chat-list");
const chatViewEl = document.getElementById("chat-view");
const chatTitleEl = document.getElementById("chat-title");
const messagesEl = document.getElementById("messages");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const addBtn = document.getElementById("add-btn");
const addModal = document.getElementById("add-modal");
const employeeNameInput = document.getElementById("employee-name");
const createChatBtn = document.getElementById("create-chat-btn");
const cancelBtn = document.getElementById("cancel-btn");
const backBtn = document.getElementById("back-btn");

let managerUid = null;
let currentChatId = null;
let unsubscribeMessages = null;

// ===== Notification Permission =====
if ("Notification" in window) {
  Notification.requestPermission().then((permission) => {
    if (permission === "granted") {
      console.log("Notification permission granted.");
    }
  });
}

// শেষবার কখন অ্যাপ দেখা হয়েছে তার সময় সেভ করে রাখা (লোকাল স্টোরেজে)
let lastSeenTime = localStorage.getItem("lastSeenTime") || 0;

// ===== ম্যানেজার লগইন (Anonymous) =====
signInAnonymously(auth).then((cred) => {
  managerUid = cred.user.uid;
  console.log("Manager UID:", managerUid);
  loadChats(); // লগইন সফল হলে চ্যাট লোড করবে
}).catch(console.error);

// ===== চ্যাট লিস্ট লোড করা & নোটিফিকেশন হ্যান্ডেল করা =====
function loadChats() {
  // এই ম্যানেজারের চ্যাটগুলোই শুধু লোড হবে
  const q = query(collection(db, "chats"), where("managerId", "==", managerUid));

  onSnapshot(q, (snapshot) => {
    chatListEl.innerHTML = "";

    // ডকুমেন্টের পরিবর্তন ট্র্যাক করা (অফলাইন থেকে অনলাইন আসার সময় নোটিফিকেশনের জন্য)
    snapshot.docChanges().forEach((change) => {
      if (change.type === "modified" || change.type === "added") {
        const data = change.doc.data();
        
        if (!data.lastMessage) return;

        // মেসেজের সময় বের করা
        const msgTime = data.updatedAt ? data.updatedAt.toMillis() : Date.now();
        
        // যদি নতুন মেসেজ আসে যা lastSeenTime এর চেয়ে নতুন
        if (msgTime > lastSeenTime) {
          // যদি অ্যাপ ব্যাকগ্রাউন্ডে থাকে (অন্য ট্যাব বা মিনিমাইজ) অথবা অন্য কোনো চ্যাটে থাকে
          if (document.hidden || currentChatId !== change.doc.id) {
            showNotification(data.employeeName, data.lastMessage);
          }
        }
      }
    });

    // UI তে চ্যাট লিস্ট দেখানো
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const div = document.createElement("div");
      div.className = "chat-item";
      div.innerHTML = `<strong>${data.employeeName}</strong><br><small>${data.lastMessage || ""}</small>`;
      div.onclick = () => openChat(docSnap.id, data.employeeName);
      chatListEl.appendChild(div);
    });
  });
}

// ===== নোটিফিকেশন দেখানোর ফাংশন =====
function showNotification(employeeName, messageText) {
  if (Notification.permission === "granted") {
    const notif = new Notification(`New Message from ${employeeName}`, {
      body: messageText,
      icon: "https://cdn-icons-png.flaticon.com/512/5968/5968841.png"
    });
    
    notif.onclick = function() {
      window.focus();
      // চাইলে এখানে নির্দিষ্ট চ্যাটে ঢোকার লজিকও দেওয়া যেতে পারে
    };
  }
}

// ===== নতুন কর্মী যোগ করা (+ বাটন) =====
addBtn.onclick = () => { addModal.style.display = "flex"; };
cancelBtn.onclick = () => { addModal.style.display = "none"; };

createChatBtn.onclick = async () => {
  const empName = employeeNameInput.value.trim();
  if (!empName) return alert("কর্মীর নাম/আইডি দিন");

  const employeeCustomId = empName.toLowerCase().replace(/[^a-z0-9]/g, "") || "emp" + Date.now();
  const chatId = `${managerUid}_${employeeCustomId}`;

  try {
    await setDoc(doc(db, "chats", chatId), {
      managerId: managerUid,
      employeeId: employeeCustomId,
      employeeName: empName,
      lastMessage: "",
      updatedAt: serverTimestamp()
    });
    addModal.style.display = "none";
    employeeNameInput.value = "";
    alert("চ্যাট তৈরি হয়েছে: " + chatId);
  } catch (e) {
    console.error(e);
    alert("সমস্যা: " + e.message);
  }
};

// ===== নির্দিষ্ট চ্যাট খোলা =====
function openChat(chatId, employeeName) {
  currentChatId = chatId;
  chatTitleEl.textContent = employeeName;
  chatListEl.style.display = "none";
  chatViewEl.style.display = "block";

  // চ্যাট ওপেন করার সাথে সাথে বর্তমান সময় lastSeenTime এ সেভ করে রাখা
  // যাতে এই চ্যাটে থাকাকালীন সময়ে নতুন মেসেজ এলে নোটিফিকেশন না আসে
  lastSeenTime = Date.now();
  localStorage.setItem("lastSeenTime", lastSeenTime);

  if (unsubscribeMessages) unsubscribeMessages();

  const q = query(
    collection(db, "chats", chatId, "messages"),
    orderBy("timestamp", "asc")
  );
  
  unsubscribeMessages = onSnapshot(q, (snapshot) => {
    messagesEl.innerHTML = "";
    snapshot.forEach((docSnap) => {
      const msg = docSnap.data();
      const p = document.createElement("p");
      p.className = "msg " + (msg.senderId === managerUid ? "sent" : "received");
      p.textContent = msg.text;
      messagesEl.appendChild(p);
    });
    messagesEl.scrollTop = messagesEl.scrollHeight;
  });
}

// ===== ব্যাক বাটন =====
backBtn.onclick = () => {
  if (unsubscribeMessages) unsubscribeMessages();
  chatViewEl.style.display = "none";
  chatListEl.style.display = "flex";
  currentChatId = null;
  
  // চ্যাট থেকে বের হওয়ার সময় আবার সময় সেভ করা
  lastSeenTime = Date.now();
  localStorage.setItem("lastSeenTime", lastSeenTime);
};

// ===== মেসেজ পাঠানো =====
messageForm.onsubmit = async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !currentChatId) return;

  try {
    await addDoc(collection(db, "chats", currentChatId, "messages"), {
      senderId: managerUid,
      text: text,
      timestamp: serverTimestamp()
    });

    await setDoc(doc(db, "chats", currentChatId), {
      lastMessage: text,
      updatedAt: serverTimestamp()
    }, { merge: true });

    messageInput.value = "";
  } catch (e) {
    console.error(e);
    alert("মেসেজ পাঠানো যায়নি: " + e.message);
  }
};