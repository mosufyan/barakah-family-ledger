/** /passkey-app.html: asks this iPhone for a passkey and gives the answer to the Barakah app that opened the page. */
import "./appPage.css";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { deviceProblem, passkeysHere, wasCancelled } from "./problems.js";
import { answerAddress, onAppPage, readRequest } from "./appRequest.js";

const [title, words, go] = ["title", "words", "go"].map((id) => document.getElementById(id));
const asked = readRequest(location.hash, location.hostname);
// The question does not stay in the address.
history.replaceState(null, "", location.pathname);

/** @returns the server's own words when it did not write this request, or "" */
async function refused({ written }) {
  if (!written) return "";
  const res = await fetch("./api/auth/passkeys/app-page", { method: "POST", credentials: "omit", headers: { "content-type": "application/json" }, body: JSON.stringify(written) }).catch(() => null);
  if (res?.ok) return "";
  return (await res?.json().catch(() => null))?.error || "Could not reach Barakah. Check your connection, then try again.";
}

async function ask() {
  go.hidden = true;
  words.textContent = asked.adding ? asked.account : "";
  try {
    const optionsJSON = { ...asked.options, challenge: await onAppPage(asked.options.challenge) };
    const answer = asked.adding ? await startRegistration({ optionsJSON }) : await startAuthentication({ optionsJSON });
    location.replace(answerAddress(answer));
    words.textContent = "Going back to Barakah…";
  } catch (reason) {
    // Closing iPhone's window is a choice: the button is there to go on.
    if (!wasCancelled(reason)) words.textContent = deviceProblem(reason, asked.adding ? "add" : "use");
    go.hidden = false;
  }
}

if (!asked) {
  words.textContent = "Open the Barakah app on your iPhone to use a passkey there.";
} else if (!passkeysHere()) {
  title.textContent = asked.adding ? "Add a passkey" : "Sign in to Barakah";
  words.textContent = "This phone cannot use passkeys here. Go back and use your password.";
} else {
  title.textContent = asked.adding ? "Add a passkey" : "Sign in to Barakah";
  go.addEventListener("click", ask);
  // Not awaited here: an await at the top of a page's file makes the build split the website's styles into
  // parts that load in another order, and layouts shift. passkey-app.spec.js watches for it.
  void refused(asked).then((no) => {
    if (no) words.textContent = no;
    else void ask();
  });
}
