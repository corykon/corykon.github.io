import { localBinder } from "./collection.js";
import { firebaseConfig } from "./firebase-config.js";

const element = (id) => document.getElementById(id);
const email = element("auth-email");
const password = element("auth-password");
const form = element("auth-form");
const account = element("account");
const screen = element("auth-screen");
let signingUp = false;
let authResolved = false;
let loadingTimer;
let services;
let user;
let ready = false;
let unsubscribe;
let sessionVersion = 0;

function errorMessage(message = "") {
  element("auth-error").hidden = !message;
  element("auth-message").textContent = message;
}

function showLoading(
  title,
  description = "Your cards will be ready in a moment.",
) {
  clearTimeout(loadingTimer);
  document.body.classList.add("session-loading");
  document.body.classList.remove("auth-active", "app-enter");
  element("session-loading").hidden = false;
  element("loading-title").textContent = title;
  element("loading-description").textContent = description;
  element("loading-actions").hidden = true;
  screen.hidden = true;
  element("main").hidden = true;
  document.querySelector("footer").hidden = true;
  loadingTimer = setTimeout(() => {
    element("loading-description").textContent =
      "This is taking longer than usual. Check your connection, or try again.";
    element("loading-actions").hidden = false;
    element("loading-signout").hidden = !user;
  }, 12000);
}
function stopLoading() {
  clearTimeout(loadingTimer);
  element("session-loading").hidden = true;
  document.body.classList.remove("session-loading");
}
function migrationStored(key) {
  try {
    return localStorage.getItem(key) === "done";
  } catch {
    return false;
  }
}
function markMigration(key) {
  try {
    localStorage.setItem(key, "done");
  } catch {}
}
function showScreen(show) {
  stopLoading();
  if (!show) document.body.classList.add("app-enter");
  screen.hidden = !show;
  element("main").hidden = show;
  document.querySelector("footer").hidden = show;
  document.body.classList.toggle("auth-active", show);
  errorMessage();
  if (show) email.focus();
  else account.focus();
}

function fieldError(input, message = "") {
  const id = input === email ? "email-error" : "password-error";
  element(id).textContent = message;
  input.setAttribute("aria-invalid", String(Boolean(message)));
}

function readableError(error) {
  switch (error.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "That email and password combination didn’t work.";
    case "auth/email-already-in-use":
      return "An account already exists for this email. Sign in instead.";
    case "auth/weak-password":
      return "Choose a password with at least 6 characters.";
    case "auth/unauthorized-domain":
      return location.hostname === "127.0.0.1"
        ? "For Google sign-in, open this page using localhost instead of 127.0.0.1."
        : "This domain isn’t enabled for Google sign-in. Open PokéBinder at coryfugate.com.";
    case "auth/popup-blocked":
      return "Your browser blocked the Google sign-in window. Allow pop-ups and try again.";
    case "auth/network-request-failed":
      return "Check your connection and try again.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again.";
    default:
      return "Sign-in couldn’t finish. Try again in a moment.";
  }
}

async function signIn(action) {
  errorMessage();
  if (!services) {
    errorMessage(
      firebaseConfig
        ? "Sign-in is unavailable. Refresh and try again."
        : "Online sign-in isn’t connected yet.",
    );
    return;
  }
  const buttons = ["auth-submit", "auth-google", "auth-mode"].map(element);
  buttons.forEach((button) => {
    button.disabled = true;
  });
  screen.setAttribute("aria-busy", "true");
  showLoading("Signing you in…", "Opening your collection securely.");
  try {
    await action();
  } catch (error) {
    showScreen(true);
    if (error.code !== "auth/popup-closed-by-user")
      errorMessage(readableError(error));
  } finally {
    buttons.forEach((button) => {
      button.disabled = false;
    });
    screen.removeAttribute("aria-busy");
  }
}

export function connectAccount({
  readLocalLibrary,
  applyLibrary,
  restoreLocal,
  notify,
  setBusy,
  accountChanged,
}) {
  async function signOut() {
    if (!user) return;
    try {
      await services.authApi.signOut(services.auth);
    } catch {
      notify("Sign-out couldn’t finish. Try again.");
    }
  }
  element("account-signout").addEventListener("click", signOut);
  element("loading-signout").addEventListener("click", signOut);
  element("loading-retry").addEventListener("click", () => location.reload());
  showLoading("Opening PokéBinder…", "Checking your saved session.");
  element("dismiss-error").addEventListener("click", () => {
    errorMessage();
    email.focus();
  });
  for (const input of [email, password])
    input.addEventListener("input", () => fieldError(input));
  function updatePasswordToggle() {
    const toggle = element("show-password");
    toggle.hidden = !password.value;
    if (!password.value) {
      password.type = "password";
      toggle.textContent = "Show";
      toggle.setAttribute("aria-label", "Show password");
      toggle.setAttribute("aria-pressed", "false");
    }
  }
  password.addEventListener("input", updatePasswordToggle);
  password.addEventListener("change", updatePasswordToggle);
  form.addEventListener("reset", () => queueMicrotask(updatePasswordToggle));
  updatePasswordToggle();
  element("show-password").addEventListener("click", (event) => {
    const visible = password.type === "password";
    password.type = visible ? "text" : "password";
    event.currentTarget.textContent = visible ? "Hide" : "Show";
    event.currentTarget.setAttribute(
      "aria-label",
      visible ? "Hide password" : "Show password",
    );
    event.currentTarget.setAttribute("aria-pressed", String(visible));
  });
  element("auth-mode").addEventListener("click", () => {
    signingUp = !signingUp;
    element("auth-submit").textContent = signingUp
      ? "Create account"
      : "Sign in";
    element("auth-intro").textContent = signingUp
      ? "Track your Pokémon collection."
      : "Track your Pokémon collection.";
    element("auth-mode").textContent = signingUp
      ? "Back to sign in"
      : "Create an account";
    password.autocomplete = signingUp ? "new-password" : "current-password";
    fieldError(email);
    fieldError(password);
    errorMessage();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const emailIssue = email.validity.valid ? "" : "Enter a valid email.";
    const passwordIssue = !password.value
      ? "Enter your password."
      : signingUp && password.value.length < 6
        ? "Use at least 6 characters."
        : "";
    fieldError(email, emailIssue);
    fieldError(password, passwordIssue);
    if (emailIssue || passwordIssue) {
      (emailIssue ? email : password).focus();
      return;
    }
    signIn(() => {
      const { auth, authApi } = services;
      const submit = signingUp
        ? authApi.createUserWithEmailAndPassword
        : authApi.signInWithEmailAndPassword;
      return submit(auth, email.value.trim(), password.value);
    });
  });
  element("auth-google").addEventListener("click", () =>
    signIn(() => {
      const { auth, authApi } = services;
      return authApi.signInWithPopup(auth, new authApi.GoogleAuthProvider());
    }),
  );

  if (!firebaseConfig) {
    authResolved = true;
    showScreen(true);
    return;
  }
  const sdk = "https://www.gstatic.com/firebasejs/11.10.0/";
  Promise.all([
    import(sdk + "firebase-app.js"),
    import(sdk + "firebase-auth.js"),
    import(sdk + "firebase-firestore.js"),
  ])
    .then(([appApi, authApi, dbApi]) => {
      const app = appApi.initializeApp(firebaseConfig);
      const auth = authApi.initializeAuth(app, {
        persistence: [
          authApi.indexedDBLocalPersistence,
          authApi.browserLocalPersistence,
        ],
        popupRedirectResolver: authApi.browserPopupRedirectResolver,
      });
      const db = dbApi.getFirestore(app);
      services = { auth, authApi, db, dbApi };
      authApi.onAuthStateChanged(auth, async (current) => {
        authResolved = true;
        const version = ++sessionVersion;
        const previous = user;
        unsubscribe?.();
        user = current;
        ready = false;
        if (current || previous) setBusy(Boolean(current));
        if (current)
          showLoading(
            "Loading your binders…",
            "Gathering your cards and collection progress.",
          );

        if (!current) {
          showScreen(true);
          if (previous) {
            accountChanged(null);
            restoreLocal();
          }
          return;
        }
        accountChanged(current);
        const libraryRef = dbApi.collection(
          db,
          "binders",
          current.uid,
          "collections",
        );
        try {
          const local = readLocalLibrary();
          const migrationKey = `pokebinder.migration.v1.${current.uid}.${Object.keys(local).sort().join(",")}`;
          if (!migrationStored(migrationKey)) {
            // Preserve the original single-binder document as a named collection.
            const legacy = await dbApi.getDoc(
              dbApi.doc(db, "binders", current.uid),
            );
            const imported = { ...local };
            if (legacy.exists()) imported.legacy = localBinder(legacy.data());
            for (const [id, binder] of Object.entries(imported)) {
              if (version !== sessionVersion) return;
              const ref = dbApi.doc(libraryRef, id);
              await dbApi.runTransaction(db, async (transaction) => {
                const existing = await transaction.get(ref);
                if (!existing.exists())
                  transaction.set(ref, {
                    ...binder,
                    name: binder.name || "My collection",
                    cards: binder.cards,
                  });
              });
            }
            if (version !== sessionVersion) return;
            markMigration(migrationKey);
          }
          if (version !== sessionVersion) return;
          unsubscribe = dbApi.onSnapshot(
            libraryRef,
            (snapshot) => {
              if (version !== sessionVersion) return;
              const library = Object.fromEntries(
                snapshot.docs
                  .filter((doc) => doc.data().deleted !== true)
                  .map((doc) => [doc.id, localBinder(doc.data())]),
              );
              const entering = !ready;
              if (entering) setBusy(false);
              ready = true;
              notify("");
              applyLibrary(library);
              if (entering) {
                showScreen(false);
                form.reset();
              }
            },
            () => {
              if (version !== sessionVersion) return;
              ready = false;
              setBusy(true);
              showScreen(false);
              notify(
                "Couldn’t load your binders. Sign out and back in to retry.",
              );
            },
          );
        } catch {
          if (version !== sessionVersion) return;
          showScreen(false);
          notify(
            "Couldn’t load your synced binder. Editing is paused to protect your collection. Sign out and back in to retry.",
          );
        }
      });
    })
    .catch(() => {
      authResolved = true;
      showScreen(true);
      errorMessage(
        "Online sign-in couldn’t load. Check your connection and refresh to retry.",
      );
    });
}

export function syncChange(binderId, change) {
  if (!user || !ready)
    return Promise.reject(new Error("Binder sync is unavailable"));
  const { db, dbApi } = services;
  return dbApi.setDoc(
    dbApi.doc(db, "binders", user.uid, "collections", binderId),
    change,
    { merge: true },
  );
}
export function openSignIn() {
  if (!authResolved) return;
  showScreen(true);
}
export function closeSignIn() {
  if (user) showScreen(false);
}

export function isSignedIn() {
  return Boolean(user);
}
