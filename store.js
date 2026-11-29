// Stockage : Firebase (comptes + Firestore partagé, hors ligne compris) ou, tant que
// firebase-config.js n'est pas rempli, stockage local sur le téléphone.
import { firebaseConfig } from "./firebase-config.js";

const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
export const configured = !!firebaseConfig && !!firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith("VOTRE");

const clean = o => JSON.parse(JSON.stringify(o));
const COLLS = ["tickets", "zones", "subzones", "reports", "consignes", "notes", "defis"];

const AUTH_ERRORS = {
  "auth/invalid-email": "Adresse e-mail invalide.",
  "auth/user-not-found": "Aucun compte avec cette adresse.",
  "auth/wrong-password": "Mot de passe incorrect.",
  "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
  "auth/invalid-login-credentials": "E-mail ou mot de passe incorrect.",
  "auth/email-already-in-use": "Un compte existe déjà avec cette adresse. Connectez-vous.",
  "auth/weak-password": "Le mot de passe doit contenir au moins 6 caractères.",
  "auth/too-many-requests": "Trop de tentatives. Patientez quelques minutes.",
  "auth/popup-closed-by-user": "Connexion Google annulée.",
  "auth/cancelled-popup-request": "Connexion Google annulée.",
  "auth/popup-blocked": "Le navigateur a bloqué la fenêtre Google. Ouvrez l'application dans Chrome, autorisez les fenêtres surgissantes, puis réessayez.",
  "auth/unauthorized-domain": "Ce site n'est pas autorisé dans Firebase (Authentication > Paramètres > Domaines autorisés).",
  "auth/operation-not-allowed": "La connexion Google n'est pas encore activée dans Firebase.",
  "auth/network-request-failed": "Pas de connexion internet. Réessayez quand le réseau revient.",
  "auth/missing-password": "Saisissez le mot de passe.",
  "permission-denied": "Vous n'avez pas le droit de faire cette modification.",
  "unavailable": "Serveur injoignable pour le moment. La saisie sera envoyée au retour du réseau.",
};
export const errorText = e => AUTH_ERRORS[e && e.code] || (e && e.message) || "Une erreur est survenue.";

/* ================= Firebase ================= */
async function firebaseStore(){
  const [appMod, authMod, fs] = await Promise.all([
    import(FB + "firebase-app.js"), import(FB + "firebase-auth.js"), import(FB + "firebase-firestore.js"),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  let db;
  try { db = fs.initializeFirestore(app, {localCache: fs.persistentLocalCache({tabManager: fs.persistentMultipleTabManager()})}); }
  catch (e) { db = fs.getFirestore(app); }
  let unsubs = [];

  return {
    mode: "firebase",
    onAuth: cb => authMod.onAuthStateChanged(auth, u => cb(u ? {uid: u.uid, email: u.email, nom: u.displayName || ""} : null)),
    signIn: (email, pw) => authMod.signInWithEmailAndPassword(auth, email, pw),
    async signInGoogle(){
      const provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters({prompt: "select_account"});
      // Pas de redirection : sur Android, le navigateur isole le stockage et la connexion échoue
      // (« missing initial state »). On reste sur la fenêtre Google et on affiche un message clair.
      await authMod.signInWithPopup(auth, provider);
    },
    async signUp(nom, email, pw){
      const cred = await authMod.createUserWithEmailAndPassword(auth, email, pw);
      try { await authMod.updateProfile(cred.user, {displayName: nom}); } catch (e) {}
      await fs.setDoc(fs.doc(db, "users", cred.user.uid), {nom, email, role: "attente", createdAt: Date.now()});
    },
    reset: email => authMod.sendPasswordResetEmail(auth, email),
    signOut: () => { unsubs.forEach(u => u()); unsubs = []; return authMod.signOut(auth); },
    watchProfile(user, cb){
      const ref = fs.doc(db, "users", user.uid);
      const mail = String(user.email || "").toLowerCase();
      const base = {nom: user.nom || mail.split("@")[0], email: user.email || "", createdAt: Date.now()};
      let tried = false;
      return fs.onSnapshot(ref, async snap => {
        if (!snap.exists()){
          if (tried) return; tried = true;
          // 1) invitation envoyée par un administrateur, 2) tout premier compte = administrateur, 3) en attente.
          let role = null;
          try { const inv = await fs.getDoc(fs.doc(db, "invitations", mail)); if (inv.exists() && ["technicien", "chef", "admin"].includes(inv.data().role)) role = inv.data().role; } catch (e) {}
          const order = role ? [role, "attente"] : ["admin", "attente"];
          for (const r of order){
            try { await fs.setDoc(ref, Object.assign({}, base, {role: r})); return; } catch (e) { if (r === "attente") cb(null, e); }
          }
          return;
        }
        const d = snap.data();
        if (d.role === "attente" && !tried){
          tried = true;
          let up = null;
          try { const inv = await fs.getDoc(fs.doc(db, "invitations", mail)); if (inv.exists()) up = inv.data().role; } catch (e) {}
          for (const r of [up, "admin"]){
            if (!r || r === "attente") continue;
            try { await fs.updateDoc(ref, {role: r}); return; } catch (e) {}
          }
        }
        cb(Object.assign({uid: user.uid}, d));
      }, e => cb(null, e));
    },
    subscribe(onData, onSync, onError){
      unsubs.forEach(u => u()); unsubs = [];
      COLLS.forEach(c => unsubs.push(fs.onSnapshot(fs.collection(db, c), {includeMetadataChanges: c === "tickets"}, snap => {
        onData(c, snap.docs.map(d => Object.assign({id: d.id}, d.data())));
        if (c === "tickets") onSync({pending: snap.metadata.hasPendingWrites, cache: snap.metadata.fromCache});
      }, onError)));
      unsubs.push(fs.onSnapshot(fs.collection(db, "invitations"), snap => onData("invitations", snap.docs.map(d => Object.assign({id: d.id}, d.data()))), () => {}));
      unsubs.push(fs.onSnapshot(fs.collection(db, "users"), snap => onData("users", snap.docs.map(d => Object.assign({uid: d.id}, d.data()))), () => {}));
      unsubs.push(fs.onSnapshot(fs.doc(db, "settings", "main"), snap => onData("settings", snap.exists() ? snap.data() : null), onError));
    },
    put: (coll, item) => fs.setDoc(fs.doc(db, coll, item.id), clean(item)),
    del: (coll, id) => fs.deleteDoc(fs.doc(db, coll, id)),
    patch: (coll, id, obj) => fs.updateDoc(fs.doc(db, coll, id), obj),
    putSettings: st => fs.setDoc(fs.doc(db, "settings", "main"), clean(st)),
    setUser: (uid, patch) => fs.updateDoc(fs.doc(db, "users", uid), clean(patch)),
    delUser: uid => fs.deleteDoc(fs.doc(db, "users", uid)),
  };
}

/* ================= Local (sans Firebase) ================= */
function localStore(){
  const KEY = "mct:local:v1";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } };
  let st = Object.assign({tickets: [], zones: [], subzones: [], reports: [], consignes: [], notes: [], defis: [], invitations: [], settings: null}, load());
  let onData = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
  const emit = c => { if (onData) onData(c, c === "settings" ? st.settings : st[c].slice()); };
  const me = {uid: "local", email: "", nom: "Vous"};
  return {
    mode: "local",
    onAuth: cb => { setTimeout(() => cb(me), 0); return () => {}; },
    signIn: async () => {}, signInGoogle: async () => {}, signUp: async () => {}, reset: async () => {}, signOut: async () => {},
    watchProfile: (user, cb) => { setTimeout(() => cb({uid: "local", nom: "Vous", role: "admin"}), 0); return () => {}; },
    subscribe(fn, onSync){ onData = fn; COLLS.forEach(emit); emit("settings"); fn("users", [{uid: "local", nom: "Vous", role: "admin"}]); onSync({pending: false, cache: false}); },
    async put(coll, item){ const a = st[coll]; const i = a.findIndex(x => x.id === item.id); if (i >= 0) a[i] = clean(item); else a.push(clean(item)); save(); emit(coll); },
    async del(coll, id){ st[coll] = st[coll].filter(x => x.id !== id); save(); emit(coll); },
    async patch(coll, id, obj){
      const it = st[coll].find(x => x.id === id); if (!it) return;
      for (const [k, v] of Object.entries(obj)){ const p = k.split("."); let o = it; while (p.length > 1){ const q = p.shift(); o[q] = o[q] || {}; o = o[q]; } o[p[0]] = v; }
      save(); emit(coll);
    },
    async putSettings(s){ st.settings = clean(s); save(); emit("settings"); },
    async setUser(){}, async delUser(){},
  };
}

export async function createStore(){
  if (!configured) return localStore();
  return firebaseStore();
}
